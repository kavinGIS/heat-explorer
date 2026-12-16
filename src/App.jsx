import { useEffect, useMemo, useState } from "react";
import {
  Button, Card, Col, DatePicker, Empty, Form, Input, Layout, Pagination,
  Row, Segmented, Select, Space, Spin, Table, Tabs, Tag, Typography,
} from "antd";
import { SearchOutlined, ReloadOutlined, AppstoreOutlined, TableOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { load } from "./data.js";

const { Title, Paragraph, Text, Link } = Typography;

const SORT_OPTIONS = [
  { value: "ts", label: "Date" },
  { value: "title", label: "Title" },
  { value: "organisation", label: "Organisation" },
  { value: "category", label: "Category" },
  { value: "state", label: "State" },
];

const EMPTY_FILTERS = { text: "", cat: [], org: [], state: [], theme: [], range: null };

const uniqOpts = (rows, k) =>
  [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort().map((v) => ({ value: v, label: v }));

export default function App() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm();

  const [filters, setFilters] = useState(EMPTY_FILTERS); // applied on Search
  const [tab, setTab] = useState("all");
  const [month, setMonth] = useState(null);               // dayjs | null
  const [view, setView] = useState("cards");
  const [sort, setSort] = useState({ key: "ts", dir: "desc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  useEffect(() => { load().then(setRows).finally(() => setLoading(false)); }, []);

  const opts = useMemo(() => ({
    cat: uniqOpts(rows, "category"),
    org: uniqOpts(rows, "organisation"),
    state: uniqOpts(rows, "state"),
    theme: uniqOpts(rows, "heat_theme"),
  }), [rows]);

  const data = useMemo(() => {
    const f = filters;
    const q = f.text.trim().toLowerCase();
    const curStart = dayjs().startOf("month").valueOf();
    const nextStart = dayjs().add(1, "month").startOf("month").valueOf();
    const m0 = month ? month.startOf("month").valueOf() : null;
    const m1 = month ? month.add(1, "month").startOf("month").valueOf() : null;
    const from = f.range?.[0] ? f.range[0].startOf("day").valueOf() : null;
    const to = f.range?.[1] ? f.range[1].endOf("day").valueOf() : null;

    const out = rows.filter((r) => {
      if (q && !`${r.title} ${r.description}`.toLowerCase().includes(q)) return false;
      if (f.cat.length && !f.cat.includes(r.category)) return false;
      if (f.org.length && !f.org.includes(r.organisation)) return false;
      if (f.state.length && !f.state.includes(r.state)) return false;
      if (f.theme.length && !f.theme.includes(r.heat_theme)) return false;
      if (from !== null && (r.ts === null || r.ts < from)) return false;
      if (to !== null && (r.ts === null || r.ts > to)) return false;
      if (tab !== "all") {                       // timeline tabs: pre-applied time criteria
        if (r.ts === null) return false;
        if (tab === "past" && !(r.ts < curStart)) return false;
        if (tab === "current" && !(r.ts >= curStart && r.ts < nextStart)) return false;
        if (tab === "upcoming" && !(r.ts >= nextStart)) return false;
        if (m0 !== null && !(r.ts >= m0 && r.ts < m1)) return false;
      }
      return true;
    });

    const s = sort.dir === "asc" ? 1 : -1;
    return out.sort((a, b) => {
      const x = a[sort.key], y = b[sort.key];
      if (x === null || x === "") return 1;      // empties last
      if (y === null || y === "") return -1;
      return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * s;
    });
  }, [rows, filters, tab, month, sort]);

  const pageRows = data.slice((page - 1) * pageSize, page * pageSize);

  const onSearch = (v) => {
    setFilters({
      text: v.text || "", cat: v.cat || [], org: v.org || [],
      state: v.state || [], theme: v.theme || [], range: v.range || null,
    });
    setPage(1);
  };
  const onReset = () => { form.resetFields(); setFilters(EMPTY_FILTERS); setPage(1); };

  const columns = [
    { title: "Title", dataIndex: "title", key: "title", sorter: true, width: 260,
      render: (t, r) => (r.link ? <Link href={r.link} target="_blank">{t}</Link> : t) },
    { title: "Organisation", dataIndex: "organisation", key: "organisation", sorter: true },
    { title: "Category", dataIndex: "category", key: "category", sorter: true,
      render: (c) => c && <Tag>{c}</Tag> },
    ...(opts.state.length ? [{ title: "State", dataIndex: "state", key: "state", sorter: true }] : []),
    { title: "Date", dataIndex: "date", key: "ts", sorter: true, width: 140 },
    { title: "Description", dataIndex: "description", key: "description", ellipsis: true },
  ].map((c) => ({ ...c, sortOrder: sort.key === c.key ? (sort.dir === "asc" ? "ascend" : "descend") : null }));

  const onTableChange = (_p, _f, sorter) => {
    if (!sorter.order) setSort({ key: "ts", dir: "desc" });
    else setSort({ key: sorter.columnKey, dir: sorter.order === "ascend" ? "asc" : "desc" });
    setPage(1);
  };

  return (
    <Layout style={{ minHeight: "100vh", background: "#fff" }}>
      <Layout.Content style={{ maxWidth: 1200, margin: "0 auto", padding: "24px 16px", width: "100%" }}>
        <Title level={3} style={{ marginTop: 0 }}>Heat Explorer</Title>

        {/* Filters */}
        <Card size="small">
          <Form form={form} layout="vertical" onFinish={onSearch}>
            <Row gutter={12}>
              <Col xs={24} md={8}>
                <Form.Item name="text" label="Description / title">
                  <Input allowClear placeholder="Search text…" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="cat" label="Category">
                  <Select mode="multiple" allowClear maxTagCount="responsive" options={opts.cat} placeholder="Any" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="org" label="Organisation">
                  <Select mode="multiple" allowClear maxTagCount="responsive" options={opts.org} placeholder="Any" />
                </Form.Item>
              </Col>
              {opts.state.length > 0 && (
                <Col xs={24} md={8}>
                  <Form.Item name="state" label="State">
                    <Select mode="multiple" allowClear maxTagCount="responsive" options={opts.state} placeholder="Any" />
                  </Form.Item>
                </Col>
              )}
              {opts.theme.length > 0 && (
                <Col xs={24} md={8}>
                  <Form.Item name="theme" label="Heat theme">
                    <Select mode="multiple" allowClear maxTagCount="responsive" options={opts.theme} placeholder="Any" />
                  </Form.Item>
                </Col>
              )}
              <Col xs={24} md={8}>
                <Form.Item name="range" label="Date range">
                  <DatePicker.RangePicker style={{ width: "100%" }} />
                </Form.Item>
              </Col>
            </Row>
            <Space>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>Search</Button>
              <Button onClick={onReset} icon={<ReloadOutlined />}>Reset</Button>
            </Space>
          </Form>
        </Card>

        {/* Timeline tabs */}
        <Tabs
          style={{ marginTop: 16 }}
          activeKey={tab}
          onChange={(k) => { setTab(k); setMonth(null); setPage(1); }}
          items={[
            { key: "all", label: "All" },
            { key: "past", label: "Past" },
            { key: "current", label: "Current" },
            { key: "upcoming", label: "Upcoming" },
          ]}
          tabBarExtraContent={tab !== "all" && (
            <DatePicker picker="month" allowClear placeholder="Any month" value={month}
              onChange={(m) => { setMonth(m); setPage(1); }} />
          )}
        />

        {/* View controls */}
        <Space wrap style={{ width: "100%", justifyContent: "space-between", marginBottom: 12 }}>
          <Space wrap>
            <Segmented value={view} onChange={setView}
              options={[
                { value: "cards", label: "Cards", icon: <AppstoreOutlined /> },
                { value: "table", label: "Table", icon: <TableOutlined /> },
              ]} />
            {view === "cards" && (
              <>
                <Select value={sort.key} options={SORT_OPTIONS} style={{ width: 150 }}
                  onChange={(key) => setSort((s) => ({ ...s, key }))} />
                <Select value={sort.dir} style={{ width: 100 }}
                  options={[{ value: "desc", label: "Desc" }, { value: "asc", label: "Asc" }]}
                  onChange={(dir) => setSort((s) => ({ ...s, dir }))} />
              </>
            )}
          </Space>
          <Text type="secondary">{data.length} result{data.length === 1 ? "" : "s"}</Text>
        </Space>

        {/* Results */}
        <Spin spinning={loading}>
          {!pageRows.length ? (
            <Empty description="No results match the current filters" />
          ) : view === "cards" ? (
            <Row gutter={[12, 12]}>
              {pageRows.map((r) => (
                <Col key={r.key} xs={24} md={12} lg={8}>
                  <Card size="small" style={{ height: "100%" }}
                    title={r.link ? <Link href={r.link} target="_blank">{r.title}</Link> : r.title}
                    extra={r.category && <Tag>{r.category}</Tag>}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {[r.organisation, r.state, r.date].filter(Boolean).join(" · ")}
                    </Text>
                    <Paragraph ellipsis={{ rows: 4, expandable: true, symbol: "more" }} style={{ marginTop: 8, marginBottom: 0 }}>
                      {r.description}
                    </Paragraph>
                  </Card>
                </Col>
              ))}
            </Row>
          ) : (
            <Table size="small" columns={columns} dataSource={pageRows} pagination={false}
              onChange={onTableChange} scroll={{ x: 800 }} />
          )}
        </Spin>

        <Pagination
          style={{ marginTop: 16, textAlign: "center" }}
          current={page} pageSize={pageSize} total={data.length}
          showSizeChanger pageSizeOptions={[6, 12, 24, 48]}
          onChange={(p, s) => { setPage(s !== pageSize ? 1 : p); setPageSize(s); }}
        />
      </Layout.Content>
    </Layout>
  );
}
