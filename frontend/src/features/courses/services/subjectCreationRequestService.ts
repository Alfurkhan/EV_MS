import api from "../../../api/axios";

export type SubjectRequestAssignment = {
    gradeId: number;
    gradeName: string;
    sectionId: number;
    sectionName: string;
};

export type SubjectCreationRequest = {
    id: number;
    facultyId: number;
    facultyName: string;
    facultyEmail: string;
    academicYearId: number;
    academicYearName: string;
    name: string;
    code: string;
    description: string | null;
    status: "PENDING" | "APPROVED" | "REJECTED";
    subjectId: number | null;
    subjectName: string | null;
    rejectionReason: string | null;
    createdAt: string;
    reviewedAt: string | null;
    gradeAssignments: SubjectRequestAssignment[];
};

export type SubjectRequestGradeSections = { gradeId: number; sectionIds: number[] };

export async function submitSubjectCreationRequest(data: {
    name: string;
    code: string;
    description?: string;
    gradeAssignments: SubjectRequestGradeSections[];
}): Promise<SubjectCreationRequest> {
    const response = await api.post<SubjectCreationRequest>("/subject-creation-requests", data);
    return response.data;
}

export async function getMySubjectCreationRequests(): Promise<SubjectCreationRequest[]> {
    const response = await api.get<SubjectCreationRequest[]>("/subject-creation-requests/my");
    return response.data;
}

export async function getSubjectCreationRequests(): Promise<SubjectCreationRequest[]> {
    const response = await api.get<SubjectCreationRequest[]>("/subject-creation-requests");
    return response.data;
}

export async function approveSubjectCreationRequest(id: number, data: {
    subjectId?: number;
    gradeAssignments?: SubjectRequestGradeSections[];
}): Promise<SubjectCreationRequest> {
    const response = await api.post<SubjectCreationRequest>(`/subject-creation-requests/${id}/approve`, data);
    return response.data;
}

export async function rejectSubjectCreationRequest(id: number, rejectionReason: string): Promise<SubjectCreationRequest> {
    const response = await api.post<SubjectCreationRequest>(`/subject-creation-requests/${id}/reject`, { rejectionReason });
    return response.data;
}
