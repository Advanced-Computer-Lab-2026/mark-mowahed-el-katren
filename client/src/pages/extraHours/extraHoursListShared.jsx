import { Button } from "../../components/ui";
export function ExtraHoursPagination({ pagination, query }) {
    if (!pagination?.total) return null;
    return <footer className="eh-pagination"><span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} records</span><div className="extra-hours-actions"><Button disabled={query.refreshing || pagination.page <= 1} onClick={() => query.setFilter("page", String(pagination.page - 1))}>Previous</Button><Button disabled={query.refreshing || pagination.page >= pagination.totalPages} onClick={() => query.setFilter("page", String(pagination.page + 1))}>Next</Button></div></footer>;
}
