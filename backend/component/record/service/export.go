package service

import (
	"bytes"
	"context"
	"encoding/csv"
	"fmt"
	"strconv"
	"time"

	"harmony/infra/consts"
	modelfilter "harmony/infra/model/filter"
	"harmony/infra/model/record"
)

// ExportRecordCSV 按与列表相同的筛选导出全部匹配记录，不分页；金额为元，UTF-8 BOM。
func (s *RecordSrv) ExportRecordCSV(ctx context.Context, param *record.SearchRecordParam) ([]byte, error) {
	if param == nil {
		param = &record.SearchRecordParam{}
	}
	if param.Filter == nil {
		param.Filter = &modelfilter.Filter{}
	}
	// Limit 为 0 时 AddFilter 不加分页，导出全量。
	param.Filter.Limit = 0
	param.Filter.Offset = 0

	items, _, err := s.SearchRecord(ctx, param)
	if err != nil {
		return nil, err
	}

	var buf bytes.Buffer
	buf.Write([]byte{0xEF, 0xBB, 0xBF})
	writer := csv.NewWriter(&buf)
	header := []string{
		"记录ID", "日期", "方向", "亲友姓名", "亲友备注", "礼簿", "事情", "金额(元)", "备注", "创建时间", "更新时间",
	}
	if err := writer.Write(header); err != nil {
		s.log.Error(ctx).Err(err).Msg("write csv header failed")
		return nil, err
	}
	for _, item := range items {
		row := []string{
			strconv.FormatInt(item.ID, 10),
			item.OccurredOn,
			directionLabel(item.Direction),
			item.PersonName,
			item.PersonRemark,
			item.BookName,
			item.Matter,
			centToYuan(item.AmountCent),
			item.Note,
			formatMillis(item.CreatedAt),
			formatMillis(item.UpdatedAt),
		}
		if err := writer.Write(row); err != nil {
			s.log.Error(ctx).Err(err).Int64("recordID", item.ID).Msg("write csv row failed")
			return nil, err
		}
	}
	writer.Flush()
	if err := writer.Error(); err != nil {
		s.log.Error(ctx).Err(err).Msg("flush csv failed")
		return nil, err
	}
	return buf.Bytes(), nil
}

func directionLabel(direction string) string {
	switch direction {
	case consts.DirectionIn:
		return "收"
	case consts.DirectionOut:
		return "送"
	default:
		return direction
	}
}

func centToYuan(cent int64) string {
	sign := ""
	if cent < 0 {
		sign = "-"
		cent = -cent
	}
	return fmt.Sprintf("%s%d.%02d", sign, cent/100, cent%100)
}

func formatMillis(ms int64) string {
	if ms <= 0 {
		return ""
	}
	return time.UnixMilli(ms).In(time.Local).Format("2006-01-02 15:04:05")
}
