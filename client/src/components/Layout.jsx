import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import "./Layout.css";

export default function Layout() {
    return (
        <div className="layout-root">
            <Sidebar />
            <main className="layout-main">
                <header className="layout-header">
                    <h2>University Portal</h2>
                    <div className="user-profile">
                        <span className="badge badge-accent">Student</span>
                        <div className="avatar">JD</div>
                    </div>
                </header>
                <div className="layout-content">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
