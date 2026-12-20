import api from "../../../api/axios";

export interface ActivityFeedItem {
    id: number;
    eventType: string;
    actorName: string;
    actorRole: string;
    title: string;
    description: string;
    targetUrl: string | null;
    occurredAt: string;
}

export async function getRecentActivities(): Promise<ActivityFeedItem[]> {
    return (await api.get<ActivityFeedItem[]>("/activity-feed")).data;
}
