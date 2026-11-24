import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, WalletCards } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../components/ui";
import "./WalletPage.css";

const money = new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP" });
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function requestError(error) {
    return error.response?.data?.message || (error.response ? "We could not load your wallet." : "We could not reach the server.");
}

export default function WalletPage() {
    const [wallet, setWallet] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [moreError, setMoreError] = useState("");
    const [loadingMore, setLoadingMore] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        setLoadError("");
        axiosClient.get("/wallet/me", { params: { page: 1, limit: 25 }, signal: controller.signal })
            .then(({ data }) => setWallet(data.wallet))
            .catch((error) => {
                if (!controller.signal.aborted) setLoadError(requestError(error));
            });
        return () => controller.abort();
    }, [reloadKey]);

    async function loadMore() {
        setLoadingMore(true);
        setMoreError("");
        try {
            const { data } = await axiosClient.get("/wallet/me", { params: { page: wallet.pagination.page + 1, limit: 25 } });
            setWallet((current) => ({ ...data.wallet, transactions: [...current.transactions, ...data.wallet.transactions] }));
        } catch (error) {
            setMoreError(requestError(error));
        } finally {
            setLoadingMore(false);
        }
    }

    return (
        <div>
            <PageHeader title="My wallet" actions={<Link className="btn" to="/student/extra-hours/history">Extra-hours financial history</Link>} />
            {loadError ? <ErrorState message={loadError} onRetry={retry} /> : !wallet ? <LoadingState label="Loading your wallet..." /> : (
                <div className="wallet-sections">
                    <section className="card wallet-card" aria-labelledby="wallet-balance-heading">
                        <h2 id="wallet-balance-heading">Available balance</h2>
                        <p className="wallet-balance">{money.format(wallet.balance)}</p>
                    </section>

                    <section className="card wallet-card" aria-labelledby="wallet-history-heading">
                        <h2 id="wallet-history-heading">Transactions</h2>
                        {wallet.transactions.length === 0 ? (
                            <EmptyState icon={WalletCards} title="No transactions yet" description="Refunds add to your balance, and payments are deducted from it." />
                        ) : (
                            <div className="wallet-table-wrap">
                                <table className="table wallet-table">
                                    <thead>
                                        <tr>
                                            <th scope="col">Type</th>
                                            <th scope="col">Amount</th>
                                            <th scope="col">Date</th>
                                            <th scope="col">Related to</th>
                                            <th scope="col">Balance after</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {wallet.transactions.map((transaction) => {
                                            const isCredit = transaction.type === "refund_credit";
                                            const Icon = isCredit ? ArrowDownLeft : ArrowUpRight;
                                            return (
                                                <tr key={transaction.id}>
                                                    <td><span className={`wallet-type ${isCredit ? "wallet-credit" : ""}`}><Icon size={16} aria-hidden="true" />{isCredit ? "Refund credit" : "Payment debit"}</span></td>
                                                    <td>{money.format(transaction.amount)}</td>
                                                    <td>{dateTime.format(new Date(transaction.date))}</td>
                                                    <td>
                                                        <span className="wallet-related">{transaction.related.type}</span>
                                                        <small>{transaction.related.reference ? <Link to={`/student/extra-hours/${transaction.related.id}`}>{transaction.related.reference}</Link> : transaction.related.id}</small>
                                                    </td>
                                                    <td>{money.format(transaction.balanceAfter)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        {moreError && <Alert tone="error" onDismiss={() => setMoreError("")}>{moreError}</Alert>}
                        {wallet.pagination.page < wallet.pagination.totalPages && (
                            <div className="wallet-more"><Button loading={loadingMore} onClick={loadMore}>Load more</Button></div>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
