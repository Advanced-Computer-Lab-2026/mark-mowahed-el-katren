import axios from "axios";

/**
 * Single shared axios instance. Every feature's API calls (auth, users,
 * courses, ...) should import this instead of creating their own client,
 * so the base URL and future auth-token attachment logic live in one place.
 */
const axiosClient = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

export default axiosClient;