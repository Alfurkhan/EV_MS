import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
    headers: {
        "Content-Type": "application/json",
    },
});


api.interceptors.request.use((config) => {
    const token = localStorage.getItem("accessToken");

    if (token) {
        config.headers.set("Authorization", `Bearer ${token}`);
    }

    return config;
});

api.interceptors.response.use((response) => {
    const method = response.config.method?.toLowerCase();
    if (method && method !== "get" && typeof window !== "undefined") {
        // Domain activity events are persisted as part of the successful mutation.
        // Notify mounted dashboard feeds immediately instead of waiting for polling.
        window.dispatchEvent(new Event("ev:activity-feed-refresh"));
    }
    return response;
});

export default api;