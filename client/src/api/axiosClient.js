import axios from "axios";
import { reportFailure, reportSuccess } from "./actionFeedback.js";

export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

/**
 * Single shared axios instance. Every feature's API calls (auth, users,
 * courses, ...) should import this instead of creating their own client,
 * so the base URL and future auth-token attachment logic live in one place.
 */
const axiosClient = axios.create({
    baseURL: API_BASE_URL,
});

axiosClient.interceptors.request.use((config) => {
    const token = localStorage.getItem("auth_token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
    // Kept before it becomes text, because some results are named after what was sent.
    config.feedbackBody = config.data;
    return config;
});

// Every action shows its result in a popup (actionFeedback.js), so pages don't have to.
axiosClient.interceptors.response.use(
    (response) => {
        reportSuccess(response);
        return response;
    },
    (error) => {
        if (!axios.isCancel(error)) reportFailure(error);
        return Promise.reject(error);
    }
);

export default axiosClient;
