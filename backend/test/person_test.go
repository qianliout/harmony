package test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"harmony/infra/consts"
	"harmony/infra/model/person"
	"harmony/infra/model/record"
)

func TestPersonCRUD(t *testing.T) {
	h := newHarness(t)

	personID := h.createPerson("张三", "")
	view, err := h.personSrv.GetPerson(h.ctx, &person.GetPersonParam{ID: personID, OwnerID: consts.LocalOwnerID})
	require.NoError(t, err)
	assert.Equal(t, "张三", view.DisplayName)

	items, total, err := h.personSrv.SearchPerson(h.ctx, &person.SearchPersonParam{OwnerID: consts.LocalOwnerID, Keyword: "zs"})
	require.NoError(t, err)
	assert.Equal(t, int64(1), total)
	require.Len(t, items, 1)
	assert.Equal(t, personID, items[0].ID)

	updateParam := &person.UpdatePersonParam{ID: personID, OwnerID: consts.LocalOwnerID, Name: "张三", Remark: "村东"}
	updated, err := h.personSrv.UpdatePerson(h.ctx, updateParam)
	require.NoError(t, err)
	assert.Equal(t, "张三 · 村东", updated.DisplayName)

	require.NoError(t, h.personSrv.DeletePerson(h.ctx, &person.GetPersonParam{ID: personID, OwnerID: consts.LocalOwnerID}))
	_, err = h.personSrv.GetPerson(h.ctx, &person.GetPersonParam{ID: personID, OwnerID: consts.LocalOwnerID})
	requireCode(t, err, 404, "")
}

func TestPersonDuplicateNameRejected(t *testing.T) {
	cases := []struct {
		name      string
		createAs  string
		remark    string
		wantErr   bool
		wantLabel string
	}{
		{name: "same name rejected even with remark", createAs: "张三", remark: "村西", wantErr: true},
		{name: "more specific name allowed", createAs: "张三.村西", remark: "", wantLabel: "张三.村西"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			h.createPerson("张三", "")

			param := &person.CreatePersonParam{OwnerID: consts.LocalOwnerID, Name: tc.createAs, Remark: tc.remark}
			view, err := h.personSrv.CreatePerson(h.ctx, param)
			if tc.wantErr {
				requireCode(t, err, 409, consts.ReasonDuplicatePerson)
				return
			}
			require.NoError(t, err)
			assert.Equal(t, tc.wantLabel, view.DisplayName)
		})
	}
}

func TestPersonRenameToDuplicateRejected(t *testing.T) {
	h := newHarness(t)
	h.createPerson("张三", "")
	otherID := h.createPerson("李四", "")

	param := &person.UpdatePersonParam{ID: otherID, OwnerID: consts.LocalOwnerID, Name: "张三"}
	_, err := h.personSrv.UpdatePerson(h.ctx, param)
	requireCode(t, err, 409, consts.ReasonDuplicatePerson)
}

func TestPersonDeleteWithRecords(t *testing.T) {
	h := newHarness(t)
	personID := h.createPerson("张三", "")
	bookID := h.createBook("人情礼本", "")
	h.createRecord(&record.CreateRecordParam{PersonID: personID, BookID: bookID, Direction: "in", AmountCent: 10000})

	err := h.personSrv.DeletePerson(h.ctx, &person.GetPersonParam{ID: personID, OwnerID: consts.LocalOwnerID})
	requireCode(t, err, 409, consts.ReasonHasReference)
}

func TestPersonViewCarriesSummary(t *testing.T) {
	h := newHarness(t)
	personID := h.createPerson("张三", "")
	bookID := h.createBook("人情礼本", "")
	h.createRecord(&record.CreateRecordParam{PersonID: personID, BookID: bookID, Direction: "in", AmountCent: 50000, OccurredOn: "2011-08-20"})
	h.createRecord(&record.CreateRecordParam{PersonID: personID, Direction: "out", AmountCent: 20000, OccurredOn: "2012-01-02"})

	view, err := h.personSrv.GetPerson(h.ctx, &person.GetPersonParam{ID: personID, OwnerID: consts.LocalOwnerID})
	require.NoError(t, err)
	assert.Equal(t, int64(50000), view.InCent)
	assert.Equal(t, int64(20000), view.OutCent)
	assert.Equal(t, int64(2), view.RecordCount)
	assert.Equal(t, "2012-01-02", view.LastOn)
}

func TestMatchPerson(t *testing.T) {
	cases := []struct {
		name      string
		seed      [][2]string
		matchName string
		wantName  string
		wantNil   bool
	}{
		{name: "no person returns nil", matchName: "张三", wantNil: true},
		{name: "exact name matches", seed: [][2]string{{"张三", "村东"}}, matchName: "张三", wantName: "张三 · 村东"},
		{name: "different name returns nil", seed: [][2]string{{"张三.村东", ""}}, matchName: "张三", wantNil: true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t)
			for _, seed := range tc.seed {
				h.createPerson(seed[0], seed[1])
			}
			param := &person.MatchPersonParam{OwnerID: consts.LocalOwnerID, PersonName: tc.matchName}
			matched, err := h.personSrv.MatchPerson(h.ctx, param)
			require.NoError(t, err)
			if tc.wantNil {
				assert.Nil(t, matched)
				return
			}
			require.NotNil(t, matched)
			assert.Equal(t, tc.wantName, matched.DisplayName())
		})
	}
}
