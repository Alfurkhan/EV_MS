import api from "../../../api/axios";

export interface StudentLearningResource {
    id: number;
    unitTitle: string;
    title: string;
    description: string | null;
    resourceType: "FILE" | "LINK";
    originalFileName: string | null;
    contentType: string | null;
    externalUrl: string | null;
    facultyName: string | null;
    publishedAt: string | null;
}

export async function getStudentLearningResources(subjectId: number): Promise<StudentLearningResource[]> {
    return (await api.get<StudentLearningResource[]>(`/learning-resources/student/subjects/${subjectId}`)).data;
}

export async function getStudentLearningResourceFile(resourceId: number): Promise<Blob> {
    return (await api.get<Blob>(`/learning-resources/student/${resourceId}/file`, {
        responseType: "blob",
    })).data;
}
