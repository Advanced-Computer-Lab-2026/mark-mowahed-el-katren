import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { WalletCards } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import "../pages/ExtraHours.css";

export default function ExtraHoursActionNotice() {
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [reload, setReload] = useState(0);
    useEffect(() => {
        let cancelled = false;
        setError(false);
        axiosClient.get("/extra-hours/requests/me", { params: { status: "awaiting_payment_choice", limit: 1 } })
            .then((response) => { if (!cancelled) setData(response.data); })
            .catch(() => { if (!cancelled) setError(true); });
        return () => { cancelled = true; };
    }, [reload]);
    if (error) return <div className="extra-hours-message eh-student-notice" role="alert"><span>Could not check extra-hours actions.</span><button className="btn" onClick={() => setReload((value) => value + 1)}>Retry</button><Link to="/student/extra-hours">Open my extra hours</Link></div>;
    if (!data?.pagination.total) return null;
    return <aside className="eh-student-notice extra-hours-message" role="status"><WalletCards size={23} aria-hidden="true" /><div><strong>Extra hours approved — choose a settlement option</strong><p>{data.pagination.total === 1 ? "Your approved request is ready for your payment or installment choice." : `${data.pagination.total} approved requests need your settlement choice.`}</p></div>
        <Link className="btn btn-primary" to={data.pagination.total === 1 ? `/student/extra-hours/${data.records[0].id}` : "/student/extra-hours"}>Choose settlement</Link>
    </aside>;
}
