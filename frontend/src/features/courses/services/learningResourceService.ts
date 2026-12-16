import api from "../../../api/axios";

export interface LearningResource {
    id: number;
    syllabusId: number;
    unitKey: string;
    unitTitle: string;
    title: string;
    description: string | null;
    resourceType: "FILE" | "LINK";
    status: "DRAFT" | "PUBLISHED";
    originalFileName: string | null;
    contentType: string | null;
    fileSize: number | null;
    externalUrl: string | null;
    facultyId: number;
    facultyName: string | null;
    ownedByCurrentFaculty: boolean;
    publishedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export async function getFacultyLearningResources(syllabusId: number, unitId: number): Promise<LearningResource[]> {
    return (await api.get<LearningResource>("/learning-resources/faculty", { params: { syllabusId, unitId } })).data as unknown as LearningResource[];
}

export async function uploadFacultyLearningResource(
    syllabusId: number, unitId: number, title: string, description: string, file: File,
): Promise<LearningResource> {
    const form = new FormData();
    form.append("syllabusId", String(syllabusId));
    form.append("unitId", String(unitId));
    form.append("title", title);
    if (description.trim()) form.append("description", description);
    form.append("file", file);
    return (await api.post<LearningResource>("/learning-resources/faculty/file", form, {
        headers: { "Content-Type": "multipart/form-data" },
    })).data;
}

export async function addFacultyLearningResourceLink(
    syllabusId: number, unitId: number, title: string, description: string, url: string,
): Promise<LearningResource> {
    return (await api.post<LearningResource>("/learning-resources/faculty/link", {
        syllabusId, unitId, title, description: description.trim() || null, url,
    })).data;
}

export async function updateFacultyLearningResource(
    resourceId: number, title: string, description: string,
): Promise<LearningResource> {
    return (await api.put<LearningResource>(`/learning-resources/faculty/${resourceId}`, {
        title, description: description.trim() || null,
    })).data;
}

export async function setFacultyLearningResourcePublication(
    resourceId: number, published: boolean,
): Promise<LearningResource> {
    return (await api.put<LearningResource>(`/learning-resources/faculty/${resourceId}/publication`, { published })).data;
}

export async function deleteFacultyLearningResource(resourceId: number): Promise<void> {
    await api.delete(`/learning-resources/faculty/${resourceId}`);
}

export async function getFacultyLearningResourceFile(resourceId: number): Promise<Blob> {
    return (await api.get<Blob>(`/learning-resources/faculty/${resourceId}/file`, { responseType: "blob" })).data;
}
