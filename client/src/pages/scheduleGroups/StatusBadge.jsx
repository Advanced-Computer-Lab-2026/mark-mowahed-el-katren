export default function StatusBadge({ status }) {
    return status === "published"
        ? <span className="badge badge-success">Published</span>
        : <span className="badge badge-warning">Draft</span>;
}
