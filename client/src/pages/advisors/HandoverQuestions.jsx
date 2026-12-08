import { useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, FormField } from "../../components/ui";

const EXAMPLES = ["What needs my attention first?", "Who can withdraw the extra-hours request?", "What deadlines are coming up?"];

/** Questions about one handover. Answers cite records, and the case list never depends on this. */
export default function HandoverQuestions({ studentId }) {
    const [question, setQuestion] = useState("");
    const [asking, setAsking] = useState(false);
    const [reply, setReply] = useState(null);
    const [error, setError] = useState("");

    async function ask(text) {
        const asked = text.trim();
        if (!asked || asking) return;
        setQuestion(asked);
        setAsking(true);
        setReply(null);
        setError("");
        try {
            const { data } = await axiosClient.post(`/students/${studentId}/advisor-handover/questions`, { question: asked });
            setReply({ ...data, question: asked });
        } catch (failure) {
            setError(failure.response?.data?.message || (failure.response ? "The question could not be answered." : "We could not reach the server."));
        } finally {
            setAsking(false);
        }
    }

    return (
        <section className="card handover-questions" aria-labelledby="handover-questions-heading">
            <h2 id="handover-questions-heading">Ask about this handover</h2>
            <form onSubmit={(event) => { event.preventDefault(); ask(question); }}>
                <FormField label="Your question" description="Written by an AI model from the cases on this page. Check the linked records before acting.">
                    <input type="text" maxLength={500} value={question} onChange={(event) => setQuestion(event.target.value)} />
                </FormField>
                <Button type="submit" variant="primary" icon={Send} loading={asking} disabled={!question.trim()}>Ask</Button>
            </form>
            <div className="handover-examples">
                {EXAMPLES.map((example) => <Button key={example} className="btn-sm" disabled={asking} onClick={() => ask(example)}>{example}</Button>)}
            </div>
            <div aria-live="polite">
                {error && <Alert tone="warning">{error} The case list on this page is complete without it.</Alert>}
                {reply && (
                    <div className="handover-answer">
                        <h3>{reply.question}</h3>
                        <p>{reply.answer}</p>
                        {reply.sources.length > 0 && (
                            <>
                                <h4>Records used</h4>
                                <ul>{reply.sources.map((source) => <li key={source.recordId}>{source.link ? <Link to={source.link}>{source.label}</Link> : <>{source.label} <span className="muted">(another advisor's record)</span></>}</li>)}</ul>
                            </>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
