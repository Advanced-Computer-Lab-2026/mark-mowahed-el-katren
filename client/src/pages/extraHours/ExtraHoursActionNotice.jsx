import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button } from "../../components/ui";
import axiosClient from "../../api/axiosClient.js";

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
    if (error) return <Alert tone="warning" action={<Button onClick={() => setReload((value) => value + 1)}>Try again</Button>}>Could not check extra-hours actions. <Link to="/student/extra-hours">Open my extra hours</Link></Alert>;
    if (!data?.pagination.total) return null;
    return <Alert tone="info"><strong>Extra hours approved — choose a settlement option</strong><p>{data.pagination.total === 1 ? "Your approved request is ready for your payment or installment choice." : `${data.pagination.total} approved requests need your settlement choice.`}</p>
        <Link className="btn btn-primary" to={data.pagination.total === 1 ? `/student/extra-hours/${data.records[0].id}` : "/student/extra-hours"}>Choose settlement</Link>
    </Alert>;
}
