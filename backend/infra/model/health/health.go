package health

import "fmt"

type Status struct {
	Status   string `json:"status"`
	Database string `json:"database"`
	Version  string `json:"version"`
	Time     int64  `json:"time"`
}

type CheckParam struct{}

func (p *CheckParam) Serialize() *CheckParam {
	if p == nil {
		return &CheckParam{}
	}
	return p
}

func (p *CheckParam) Check() error {
	if p == nil {
		return fmt.Errorf("请求参数为空")
	}
	return nil
}
