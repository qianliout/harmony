'use strict'

const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const $ = _.aggregate

const COL = {
  family: 'family',
  member: 'family_member',
  person: 'person',
  book: 'book',
  record: 'record',
}

const CATEGORY_LABEL = {
  renqing: '人情礼',
  huopao: '火炮',
  other: '其他',
}

function ok(data, totalItems = 0) {
  return { code: 200, msg: 'success', err: '', data, totalItems, itemsPerPage: 0, startIndex: 0, custom: null }
}

function paged(result) {
  return { ...ok(result.items, result.total), custom: { nextCursor: result.nextCursor } }
}

function keywordPattern(keyword) {
  const text = String(keyword || '').trim()
  if (!text) return null
  return db.RegExp({ regexp: text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), options: 'i' })
}

function lookup(pipeline, from, localField, as) {
  return pipeline
    .lookup({ from, localField, foreignField: '_id', as })
    .unwind({ path: '$' + as, preserveNullAndEmptyArrays: true })
}

function afterCursor(pipeline, timeField, cursor) {
  if (!cursor) return pipeline
  const sameTime = { [timeField]: cursor.time, _id: _.lt(cursor.id) }
  if (cursor.time === null) return pipeline.match(sameTime)
  return pipeline.match(_.or([{ [timeField]: _.lt(cursor.time) }, { [timeField]: null }, sameTime]))
}

function cursorFrom(doc, timeField) {
  return { time: doc[timeField] ?? null, id: doc._id }
}

async function readPage(query, params, enrich = (pipeline) => pipeline) {
  const size = Math.min(100, Math.max(1, Math.floor(Number(params.pageSize) || 20)))
  const cursor = params.cursor
  const hasCursor = cursor && typeof cursor.id === 'string' && (cursor.time === null || Number.isFinite(cursor.time))
  let pipeline = afterCursor(query(), 'createdAt', hasCursor ? cursor : null).sort({ createdAt: -1, _id: -1 })
  if (!hasCursor) {
    const offset = (Math.max(1, Math.floor(Number(params.page) || 1)) - 1) * size
    if (Number.isSafeInteger(offset) && offset > 0) pipeline = pipeline.skip(offset)
  }
  const [{ list }, count] = await Promise.all([
    enrich(pipeline.limit(size + 1)).end(),
    query().count('total').end(),
  ])
  const items = list.slice(0, size)
  const nextCursor = list.length > size ? cursorFrom(items[items.length - 1], 'createdAt') : null
  return { items, total: count.list[0]?.total || 0, nextCursor }
}

// Full-list endpoints return one response while keeping each database read bounded.
async function readAll(query, timeField = 'createdAt', enrich = (pipeline) => pipeline) {
  const items = []
  const size = 50
  let cursor = null
  for (;;) {
    const pipeline = afterCursor(query(), timeField, cursor).sort({ [timeField]: -1, _id: -1 }).limit(size)
    const { list } = await enrich(pipeline).end()
    items.push(...list)
    if (list.length < size) return items
    cursor = cursorFrom(list[list.length - 1], timeField)
  }
}

function fail(code, msg, custom = null) {
  return { code, msg, err: msg, data: null, totalItems: 0, itemsPerPage: 0, startIndex: 0, custom }
}

function now() {
  return Date.now()
}

function displayName(name, remark) {
  const n = String(name || '').trim()
  const r = String(remark || '').trim()
  return r ? `${n} · ${r}` : n
}

function categoryLabel(code) {
  return CATEGORY_LABEL[code] || code || '其他'
}

function randomInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

async function getOpenId() {
  const wxContext = cloud.getWXContext()
  return wxContext.OPENID || ''
}

async function requireMember(familyId, openid) {
  const res = await db
    .collection(COL.member)
    .where({ familyId, openid })
    .limit(1)
    .get()
  if (!res.data.length) {
    throw Object.assign(new Error('你不在这个家庭里'), { code: 403, custom: { reason: 'not_member' } })
  }
  return res.data[0]
}

async function requireAdmin(familyId, openid) {
  const member = await requireMember(familyId, openid)
  if (member.role !== 'admin') {
    throw Object.assign(new Error('只有管理员可以做这件事'), { code: 403, custom: { reason: 'not_admin' } })
  }
  return member
}

/** 按 _id 读取文档，并确认属于当前家庭，防止跨家庭写删。 */
async function loadOwnedDoc(collection, id, familyId, notFoundMsg) {
  const doc = await db.collection(collection).doc(id).get()
  if (!doc.data || doc.data.familyId !== familyId) {
    throw Object.assign(new Error(notFoundMsg), { code: 404 })
  }
  return doc.data
}

async function listMyFamilies(openid) {
  const members = await readAll(() => db.collection(COL.member).aggregate().match({ openid }), 'joinedAt')
  const items = []
  for (const m of members) {
    const fam = await db.collection(COL.family).doc(m.familyId).get()
    if (!fam.data) continue
    const countRes = await db.collection(COL.member).where({ familyId: m.familyId }).count()
    items.push({
      id: m.familyId,
      name: fam.data.name,
      inviteCode: fam.data.inviteCode,
      role: m.role,
      memberCount: countRes.total,
      createdAt: fam.data.createdAt || 0,
    })
  }
  items.sort((a, b) => b.createdAt - a.createdAt)
  return items
}

async function createFamily(openid, name) {
  const familyName = String(name || '').trim()
  if (!familyName) throw Object.assign(new Error('请填写家庭名称'), { code: 400 })
  const t = now()
  let inviteCode = randomInviteCode()
  for (let i = 0; i < 5; i += 1) {
    const exists = await db.collection(COL.family).where({ inviteCode }).limit(1).get()
    if (!exists.data.length) break
    inviteCode = randomInviteCode()
  }
  const add = await db.collection(COL.family).add({
    data: { name: familyName, inviteCode, adminOpenid: openid, createdAt: t, updatedAt: t },
  })
  await db.collection(COL.member).add({
    data: { familyId: add._id, openid, role: 'admin', nickname: '', joinedAt: t },
  })
  return {
    id: add._id,
    name: familyName,
    inviteCode,
    role: 'admin',
    memberCount: 1,
    createdAt: t,
  }
}

async function joinFamily(openid, code) {
  const inviteCode = String(code || '')
    .trim()
    .toUpperCase()
  if (!inviteCode) throw Object.assign(new Error('请填写邀请码'), { code: 400 })
  const famRes = await db.collection(COL.family).where({ inviteCode }).limit(1).get()
  if (!famRes.data.length) throw Object.assign(new Error('邀请码无效'), { code: 404 })
  const fam = famRes.data[0]
  const existed = await db.collection(COL.member).where({ familyId: fam._id, openid }).limit(1).get()
  if (existed.data.length) {
    return {
      id: fam._id,
      name: fam.name,
      inviteCode: fam.inviteCode,
      role: existed.data[0].role,
      memberCount: (await db.collection(COL.member).where({ familyId: fam._id }).count()).total,
      createdAt: fam.createdAt || 0,
    }
  }
  const t = now()
  await db.collection(COL.member).add({
    data: { familyId: fam._id, openid, role: 'member', nickname: '', joinedAt: t },
  })
  return {
    id: fam._id,
    name: fam.name,
    inviteCode: fam.inviteCode,
    role: 'member',
    memberCount: (await db.collection(COL.member).where({ familyId: fam._id }).count()).total,
    createdAt: fam.createdAt || 0,
  }
}

async function refreshInvite(openid, familyId) {
  await requireAdmin(familyId, openid)
  let inviteCode = randomInviteCode()
  for (let i = 0; i < 5; i += 1) {
    const exists = await db.collection(COL.family).where({ inviteCode }).limit(1).get()
    if (!exists.data.length) break
    inviteCode = randomInviteCode()
  }
  await db.collection(COL.family).doc(familyId).update({ data: { inviteCode, updatedAt: now() } })
  return { inviteCode }
}

async function leaveFamily(openid, familyId) {
  const member = await requireMember(familyId, openid)
  if (member.role === 'admin') {
    const admins = await db.collection(COL.member).where({ familyId, role: 'admin' }).count()
    if (admins.total <= 1) {
      throw Object.assign(new Error('你是唯一管理员，请先解散家庭后再退出'), { code: 400 })
    }
  }
  await db.collection(COL.member).doc(member._id).remove()
  return { ok: true }
}

async function dissolveFamily(openid, familyId) {
  await requireAdmin(familyId, openid)
  const collections = [COL.record, COL.person, COL.book, COL.member]
  for (const name of collections) {
    // 分批删除，避免一次超限
    for (;;) {
      const batch = await db.collection(name).where({ familyId }).limit(50).get()
      if (!batch.data.length) break
      await Promise.all(batch.data.map((row) => db.collection(name).doc(row._id).remove()))
    }
  }
  await db.collection(COL.family).doc(familyId).remove()
  return { ok: true }
}

async function kickMember(openid, familyId, targetOpenid) {
  await requireAdmin(familyId, openid)
  if (targetOpenid === openid) throw Object.assign(new Error('不能移除自己'), { code: 400 })
  const target = await db.collection(COL.member).where({ familyId, openid: targetOpenid }).limit(1).get()
  if (!target.data.length) throw Object.assign(new Error('成员不存在'), { code: 404 })
  if (target.data[0].role === 'admin') {
    throw Object.assign(new Error('不能移除管理员'), { code: 400 })
  }
  await db.collection(COL.member).doc(target.data[0]._id).remove()
  return { ok: true }
}

async function listMembers(openid, familyId) {
  await requireMember(familyId, openid)
  const rows = await readAll(() => db.collection(COL.member).aggregate().match({ familyId }), 'joinedAt')
  return rows.map((m) => ({
    openid: m.openid,
    role: m.role,
    nickname: m.nickname || '',
    joinedAt: m.joinedAt || 0,
  }))
}

function mapPerson(doc, stats = {}) {
  return {
    id: doc._id,
    name: doc.name,
    remark: doc.remark || '',
    displayName: displayName(doc.name, doc.remark),
    inCent: stats.inCent || 0,
    outCent: stats.outCent || 0,
    recordCount: stats.recordCount || 0,
    lastOn: stats.lastOn || '',
    createdAt: doc.createdAt || 0,
    updatedAt: doc.updatedAt || 0,
  }
}

function mapBook(doc, stats = {}) {
  return {
    id: doc._id,
    name: doc.name,
    category: doc.category || 'renqing',
    categoryLabel: categoryLabel(doc.category),
    description: doc.description || '',
    occurredOn: doc.occurredOn || '',
    recordCount: stats.recordCount || 0,
    inCent: stats.inCent || 0,
    createdAt: doc.createdAt || 0,
    updatedAt: doc.updatedAt || 0,
  }
}

function mapRecord(doc, personDoc, bookDoc) {
  return {
    id: doc._id,
    personId: doc.personId,
    personName: personDoc ? personDoc.name : '',
    personRemark: personDoc ? personDoc.remark || '' : '',
    personDisplayName: personDoc ? displayName(personDoc.name, personDoc.remark) : '',
    bookId: doc.bookId || '',
    bookName: bookDoc ? bookDoc.name : '',
    direction: doc.direction,
    amountCent: doc.amountCent || 0,
    matter: doc.matter || '',
    note: doc.note || '',
    occurredOn: doc.occurredOn || '',
    createdAt: doc.createdAt || 0,
    updatedAt: doc.updatedAt || 0,
  }
}

async function aggregateRecordStats(pipeline) {
  const { list } = await pipeline.group({
    _id: null,
    inCent: $.sum($.cond({ if: $.eq(['$direction', 'in']), then: '$amountCent', else: 0 })),
    outCent: $.sum($.cond({ if: $.eq(['$direction', 'in']), then: 0, else: '$amountCent' })),
    recordCount: $.sum(1),
    lastOn: $.max('$occurredOn'),
  }).end()
  return list[0] || { inCent: 0, outCent: 0, recordCount: 0, lastOn: '' }
}

function personStats(familyId, personId) {
  return aggregateRecordStats(db.collection(COL.record).aggregate().match({ familyId, personId }))
}

function bookStats(familyId, bookId) {
  return aggregateRecordStats(db.collection(COL.record).aggregate().match({ familyId, bookId, direction: 'in' }))
}

async function listPersons(openid, familyId, params) {
  await requireMember(familyId, openid)
  const regex = keywordPattern(params.keyword)
  const query = () => {
    const pipeline = db.collection(COL.person).aggregate().match({ familyId })
    return regex ? pipeline.match(_.or([{ name: regex }, { remark: regex }])) : pipeline
  }
  const page = await readPage(query, { pageSize: 50, ...params })
  page.items = await Promise.all(page.items.map(async (doc) => mapPerson(doc, await personStats(familyId, doc._id))))
  return page
}

async function getPerson(openid, familyId, id) {
  await requireMember(familyId, openid)
  const doc = await db.collection(COL.person).doc(id).get()
  if (!doc.data || doc.data.familyId !== familyId) {
    throw Object.assign(new Error('亲友不存在'), { code: 404 })
  }
  return mapPerson(doc.data, await personStats(familyId, id))
}

async function savePerson(openid, familyId, id, name, remark) {
  await requireMember(familyId, openid)
  const n = String(name || '').trim()
  const r = String(remark || '').trim()
  if (!n) throw Object.assign(new Error('请填写姓名'), { code: 400 })
  const dup = await db.collection(COL.person).where({ familyId, name: n }).limit(5).get()
  if (dup.data.some((p) => p._id !== id)) {
    throw Object.assign(new Error('这个家庭里已有同名亲友'), {
      code: 409,
      custom: { reason: 'duplicate_person' },
    })
  }
  const t = now()
  if (id) {
    await loadOwnedDoc(COL.person, id, familyId, '亲友不存在')
    await db.collection(COL.person).doc(id).update({ data: { name: n, remark: r, updatedAt: t } })
    return getPerson(openid, familyId, id)
  }
  const add = await db.collection(COL.person).add({
    data: { familyId, name: n, remark: r, createdAt: t, updatedAt: t },
  })
  return getPerson(openid, familyId, add._id)
}

async function deletePerson(openid, familyId, id) {
  await requireMember(familyId, openid)
  await loadOwnedDoc(COL.person, id, familyId, '亲友不存在')
  const count = await db.collection(COL.record).where({ familyId, personId: id }).count()
  if (count.total > 0) {
    throw Object.assign(new Error('这位亲友还有往来记录，不能删除'), {
      code: 409,
      custom: { reason: 'has_reference' },
    })
  }
  await db.collection(COL.person).doc(id).remove()
  return { ok: true }
}

async function listBooks(openid, familyId, params) {
  await requireMember(familyId, openid)
  const where = { familyId }
  if (params.category) where.category = params.category
  const regex = keywordPattern(params.keyword)
  const query = () => {
    const pipeline = db.collection(COL.book).aggregate().match(where)
    return regex ? pipeline.match(_.or([{ name: regex }, { description: regex }])) : pipeline
  }
  const rows = await readAll(query)
  const items = []
  for (const doc of rows) items.push(mapBook(doc, await bookStats(familyId, doc._id)))
  return { items, total: items.length }
}

async function getBook(openid, familyId, id) {
  await requireMember(familyId, openid)
  const doc = await db.collection(COL.book).doc(id).get()
  if (!doc.data || doc.data.familyId !== familyId) {
    throw Object.assign(new Error('礼簿不存在'), { code: 404 })
  }
  return mapBook(doc.data, await bookStats(familyId, id))
}

async function saveBook(openid, familyId, id, payload) {
  await requireMember(familyId, openid)
  const name = String(payload.name || '').trim()
  if (!name) throw Object.assign(new Error('请填写礼簿名称'), { code: 400 })
  const data = {
    name,
    category: String(payload.category || 'renqing').trim() || 'renqing',
    description: String(payload.description || '').trim(),
    occurredOn: String(payload.occurredOn || '').trim(),
    updatedAt: now(),
  }
  if (id) {
    await loadOwnedDoc(COL.book, id, familyId, '礼簿不存在')
    await db.collection(COL.book).doc(id).update({ data })
    return getBook(openid, familyId, id)
  }
  const add = await db.collection(COL.book).add({
    data: { familyId, ...data, createdAt: now() },
  })
  return getBook(openid, familyId, add._id)
}

async function deleteBook(openid, familyId, id) {
  await requireMember(familyId, openid)
  await loadOwnedDoc(COL.book, id, familyId, '礼簿不存在')
  const count = await db.collection(COL.record).where({ familyId, bookId: id }).count()
  if (count.total > 0) {
    throw Object.assign(new Error('这本礼簿还有记录，不能删除'), {
      code: 409,
      custom: { reason: 'has_reference' },
    })
  }
  await db.collection(COL.book).doc(id).remove()
  return { ok: true }
}

function joinRecordNames(pipeline) {
  return lookup(lookup(pipeline, COL.person, 'personId', 'personDoc'), COL.book, 'bookId', 'bookDoc')
}

function recordQuery(familyId, filter, regex) {
  const where = { familyId }
  if (filter.personId) where.personId = filter.personId
  if (filter.bookId) where.bookId = filter.bookId
  if (filter.direction) where.direction = filter.direction
  if (filter.from && filter.to) where.occurredOn = _.gte(filter.from).and(_.lte(filter.to))
  else if (filter.from) where.occurredOn = _.gte(filter.from)
  else if (filter.to) where.occurredOn = _.lte(filter.to)
  const pipeline = db.collection(COL.record).aggregate().match(where)
  if (!regex) return pipeline

  const remark = $.ifNull(['$personDoc.remark', ''])
  return joinRecordNames(pipeline)
    .addFields({
      searchText: $.concat([
        $.ifNull(['$personDoc.name', '']),
        $.cond({ if: $.eq([remark, '']), then: '', else: $.concat([' · ', remark]) }),
        ' ',
        $.ifNull(['$bookDoc.name', '']),
        ' ',
        $.ifNull(['$matter', '']),
        ' ',
        $.ifNull(['$note', '']),
      ]),
    })
    .match({ searchText: regex })
}

async function listRecords(openid, familyId, params) {
  await requireMember(familyId, openid)
  const regex = keywordPattern(params.keyword)
  const query = () => recordQuery(familyId, params, regex)
  const enrich = regex ? undefined : joinRecordNames
  const toRecord = (doc) => mapRecord(doc, doc.personDoc, doc.bookDoc)
  if (params.all === true && (params.personId || params.bookId)) {
    const rows = await readAll(query, 'createdAt', enrich)
    return { items: rows.map(toRecord), total: rows.length, nextCursor: null }
  }
  const page = await readPage(query, params, enrich)
  page.items = page.items.map(toRecord)
  return page
}

async function summarizeRecords(openid, familyId, filter) {
  await requireMember(familyId, openid)
  const stats = await aggregateRecordStats(recordQuery(familyId, filter, keywordPattern(filter.keyword)))
  return { count: stats.recordCount, inCent: stats.inCent, outCent: stats.outCent }
}

async function getRecord(openid, familyId, id) {
  await requireMember(familyId, openid)
  const doc = await db.collection(COL.record).doc(id).get()
  if (!doc.data || doc.data.familyId !== familyId) {
    throw Object.assign(new Error('记录不存在'), { code: 404 })
  }
  const person = await db.collection(COL.person).doc(doc.data.personId).get()
  const book = doc.data.bookId ? await db.collection(COL.book).doc(doc.data.bookId).get() : { data: null }
  return mapRecord(doc.data, person.data, book.data)
}

async function ensurePersonId(familyId, payload) {
  if (payload.personId) {
    const doc = await db.collection(COL.person).doc(payload.personId).get()
    if (!doc.data || doc.data.familyId !== familyId) {
      throw Object.assign(new Error('亲友不存在'), { code: 404 })
    }
    return payload.personId
  }
  const name = String(payload.personName || '').trim()
  if (!name) throw Object.assign(new Error('请选择或填写亲友'), { code: 400 })
  const found = await db.collection(COL.person).where({ familyId, name }).limit(5).get()
  if (found.data.length === 1) return found.data[0]._id
  if (found.data.length > 1) {
    throw Object.assign(new Error('有多位同名亲友，请选择是哪一位'), {
      code: 409,
      custom: { reason: 'person_ambiguous' },
      data: found.data.map((p) => ({ id: p._id, name: p.name, remark: p.remark || '' })),
    })
  }
  const t = now()
  const add = await db.collection(COL.person).add({
    data: {
      familyId,
      name,
      remark: String(payload.personRemark || '').trim(),
      createdAt: t,
      updatedAt: t,
    },
  })
  return add._id
}

async function saveRecord(openid, familyId, id, payload) {
  await requireMember(familyId, openid)
  const direction = payload.direction === 'out' ? 'out' : 'in'
  const amountCent = Math.max(0, Number(payload.amountCent) || 0)
  const occurredOn = String(payload.occurredOn || '').trim()
  if (!occurredOn) throw Object.assign(new Error('请选择日期'), { code: 400 })
  let bookId = ''
  let matter = ''
  if (direction === 'in') {
    bookId = String(payload.bookId || '').trim()
    if (!bookId) throw Object.assign(new Error('收礼需要选择礼簿'), { code: 400 })
    const book = await db.collection(COL.book).doc(bookId).get()
    if (!book.data || book.data.familyId !== familyId) {
      throw Object.assign(new Error('礼簿不存在'), { code: 404 })
    }
  } else {
    matter = String(payload.matter || '').trim()
  }
  const personId = await ensurePersonId(familyId, payload)
  if (direction === 'in') {
    const dupQuery = { familyId, bookId, personId, direction: 'in' }
    const dup = await db.collection(COL.record).where(dupQuery).limit(5).get()
    if (dup.data.some((r) => r._id !== id)) {
      throw Object.assign(new Error('这本礼簿里已经登记过这位亲友'), {
        code: 409,
        custom: { reason: 'duplicate_book_person' },
      })
    }
  }
  const t = now()
  const data = {
    personId,
    bookId,
    direction,
    amountCent,
    matter,
    note: String(payload.note || '').trim(),
    occurredOn,
    updatedAt: t,
  }
  if (id) {
    await loadOwnedDoc(COL.record, id, familyId, '记录不存在')
    await db.collection(COL.record).doc(id).update({ data })
    return getRecord(openid, familyId, id)
  }
  const add = await db.collection(COL.record).add({
    data: { familyId, ...data, createdAt: t },
  })
  return getRecord(openid, familyId, add._id)
}

async function deleteRecord(openid, familyId, id) {
  await requireMember(familyId, openid)
  const doc = await db.collection(COL.record).doc(id).get()
  if (!doc.data || doc.data.familyId !== familyId) {
    throw Object.assign(new Error('记录不存在'), { code: 404 })
  }
  await db.collection(COL.record).doc(id).remove()
  return { ok: true }
}

exports.main = async (event) => {
  try {
    const openid = await getOpenId()
    if (!openid) return fail(401, '未登录')
    const action = event.action || ''
    const familyId = event.familyId || ''
    switch (action) {
      case 'family.list':
        return ok(await listMyFamilies(openid))
      case 'family.create':
        return ok(await createFamily(openid, event.name))
      case 'family.join':
        return ok(await joinFamily(openid, event.inviteCode))
      case 'family.refreshInvite':
        return ok(await refreshInvite(openid, familyId))
      case 'family.leave':
        return ok(await leaveFamily(openid, familyId))
      case 'family.dissolve':
        return ok(await dissolveFamily(openid, familyId))
      case 'family.members':
        return ok(await listMembers(openid, familyId))
      case 'family.kick':
        return ok(await kickMember(openid, familyId, event.targetOpenid))
      case 'person.list':
        return paged(await listPersons(openid, familyId, event))
      case 'person.detail':
        return ok(await getPerson(openid, familyId, event.id))
      case 'person.create':
        return ok(await savePerson(openid, familyId, '', event.name, event.remark))
      case 'person.update':
        return ok(await savePerson(openid, familyId, event.id, event.name, event.remark))
      case 'person.delete':
        return ok(await deletePerson(openid, familyId, event.id))
      case 'book.list': {
        const { items, total } = await listBooks(openid, familyId, event)
        return ok(items, total)
      }
      case 'book.detail':
        return ok(await getBook(openid, familyId, event.id))
      case 'book.create':
        return ok(await saveBook(openid, familyId, '', event))
      case 'book.update':
        return ok(await saveBook(openid, familyId, event.id, event))
      case 'book.delete':
        return ok(await deleteBook(openid, familyId, event.id))
      case 'record.list':
        return paged(await listRecords(openid, familyId, event))
      case 'record.summary':
        return ok(await summarizeRecords(openid, familyId, event))
      case 'record.detail':
        return ok(await getRecord(openid, familyId, event.id))
      case 'record.create':
        return ok(await saveRecord(openid, familyId, '', event))
      case 'record.update':
        return ok(await saveRecord(openid, familyId, event.id, event))
      case 'record.delete':
        return ok(await deleteRecord(openid, familyId, event.id))
      default:
        return fail(400, `未知操作: ${action}`)
    }
  } catch (err) {
    // wx-server-sdk 的错误 code 可能是字符串（如 DATABASE_COLLECTION_NOT_EXIST），统一收敛为数字。
    const code = typeof err.code === 'number' && err.code > 0 ? err.code : 500
    const custom = err.custom || null
    const data = err.data || null
    let msg = err.message || '服务异常'
    if (/collection.*not exist|DATABASE_COLLECTION_NOT_EXIST|-502005/i.test(`${err.errCode} ${msg} ${err.code}`)) {
      msg = '云数据库集合未创建：请在云开发控制台创建 family、family_member、person、book、record'
    }
    console.error('harmony action failed', event && event.action, err)
    return {
      code,
      msg,
      err: msg,
      data,
      totalItems: 0,
      itemsPerPage: 0,
      startIndex: 0,
      custom,
    }
  }
}
