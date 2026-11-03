import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, WalletCards } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { Link } from "react-router-dom";
import "./WalletPage.css";

const money = new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP" });
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function transactionLabel(transaction) {
    return transaction.type === "refund_credit" ? "Refund credit" : "Payment debit";
}

export default function WalletPage() {
    const [wallet, setWallet] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");

    async function loadPage(page, append = false) {
        append ? setLoadingMore(true) : setLoading(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/wallet/me", { params: { page, limit: 25 } });
            setWallet((current) => ({
                ...data.wallet,
                transactions: append ? [...(current?.transactions ?? []), ...data.wallet.transactions] : data.wallet.transactions,
            }));
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load your wallet.");
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }

    useEffect(() => { loadPage(1); }, []);

    return (
        <section className="wallet-page">
            <header className="wallet-heading">
                <div><span className="wallet-eyebrow">Advising</span><h1>My wallet</h1><p>Review your current balance and wallet activity.</p></div>
                <Link className="btn" to="/student/extra-hours?tab=history">Extra-hours financial history</Link>
            </header>

            {error && <div className="wallet-message wallet-error" role="alert">{error}</div>}
            {loading && !wallet ? <div className="state">Loading wallet…</div> : wallet && <>
                <article className="card wallet-balance-card">
                    <span className="wallet-balance-icon"><WalletCards size={22} /></span>
                    <div><span className="muted">Available balance</span><strong>{money.format(wallet.balance)}</strong></div>
                    <span className="badge badge-accent">EGP</span>
                </article>

                <section className="card wallet-history-card">
                    <div className="wallet-history-heading"><div><h2>Transaction history</h2><p className="muted">Refunds add to your balance; payments are deducted.</p></div></div>
                    {wallet.transactions.length === 0 ? <p className="wallet-empty">No wallet transactions yet.</p> : <div className="wallet-table-wrap">
                        <table className="table wallet-table">
                            <thead><tr><th>Type</th><th>Amount</th><th>Date</th><th>Related to</th><th>Balance after</th></tr></thead>
                            <tbody>{wallet.transactions.map((transaction) => {
                                const isCredit = transaction.type === "refund_credit";
                                const Icon = isCredit ? ArrowDownLeft : ArrowUpRight;
                                return <tr key={transaction.id}>
                                    <td><span className={`wallet-type ${isCredit ? "wallet-credit" : "wallet-debit"}`}><Icon size={16} />{transactionLabel(transaction)}</span></td>
                                    <td>{money.format(transaction.amount)}</td>
                                    <td>{dateTime.format(new Date(transaction.date))}</td>
                                    <td><span className="wallet-related-label">{transaction.related.type}</span><code>{transaction.related.id}</code></td>
                                    <td>{money.format(transaction.balanceAfter)}</td>
                                </tr>;
                            })}</tbody>
                        </table>
                    </div>}
                    {wallet.pagination.page < wallet.pagination.totalPages && <div className="wallet-load-more"><button className="btn btn-outline-primary" type="button" onClick={() => loadPage(wallet.pagination.page + 1, true)} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</button></div>}
                </section>
            </>}
        </section>
    );
}
