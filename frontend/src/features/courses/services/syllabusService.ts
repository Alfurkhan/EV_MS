import api from "../../../api/axios";

export type SyllabusNodeType = "SECTION" | "TOPIC" | "SUBTOPIC";

export interface SyllabusNodeDraft {
    title: string;
    nodeType: SyllabusNodeType;
    numbering: string;
    parentIndex: number | null;
}

export interface SyllabusImportPreview {
    sourceFilename: string;
    detectedTopicCount: number;
    nodes: SyllabusNodeDraft[];
    warnings: string[];
}

export interface SyllabusTopic {
    id: number;
    title: string;
    position: number;
    completed: boolean;
    completedAt: string | null;
    remarks: string | null;
    nodeType: SyllabusNodeType;
    numbering: string | null;
    parentId: number | null;
}

export interface SyllabusHistoryItem {
    id: number;
    actionType: "COMPLETED" | "REOPENED" | "REMARKS_UPDATED";
    facultyName: string;
    unitTitle: string | null;
    topicTitle: string;
    topicNumbering: string | null;
    previousCompleted: boolean;
    newCompleted: boolean;
    previousRemarks: string | null;
    newRemarks: string | null;
    occurredAt: string;
}

export interface SyllabusHistoryPage {
    items: SyllabusHistoryItem[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
}

export interface SyllabusMilestone {
    key: string;
    title: string;
    numbering: string | null;
    targetDate: string;
}

export interface Syllabus {
    id: number;
    academicYearId: number;
    academicYearName: string;
    gradeId: number;
    gradeName: string;
    sectionId: number;
    sectionName: string;
    subjectId: number;
    subjectName: string;
    subjectCode: string;
    sourceName: string;
    sourceSize: number;
    startDate: string | null;
    endDate: string | null;
    totalTopics: number;
    completedTopics: number;
    topics: SyllabusTopic[];
    milestones: SyllabusMilestone[];
}

export async function previewSyllabus(file: File): Promise<SyllabusImportPreview> {
    const form = new FormData();
    form.append("file", file);
    return (await api.post<SyllabusImportPreview>("/syllabus/faculty/preview", form, {
        headers: { "Content-Type": "multipart/form-data" },
    })).data;
}

export async function getSyllabusForAssignment(
    academicYearId: number,
    gradeId: number,
    sectionId: number,
    subjectId: number,
): Promise<Syllabus> {
    return (await api.get<Syllabus>("/syllabus/faculty/assignment", {
        params: { academicYearId, gradeId, sectionId, subjectId },
    })).data;
}

export async function saveSyllabus(
    assignment: { academicYearId: number; gradeId: number; sectionId: number; subjectId: number },
    file: File,
    nodes: SyllabusNodeDraft[],
    resetProgress: boolean,
): Promise<Syllabus> {
    const form = new FormData();
    form.append("file", file);
    form.append("topics", JSON.stringify(nodes));
    form.append("resetProgress", String(resetProgress));
    return (await api.post<Syllabus>("/syllabus/faculty", form, {
        params: assignment,
        headers: { "Content-Type": "multipart/form-data" },
    })).data;
}

export async function updateSyllabusSchedule(
    assignment: { academicYearId: number; gradeId: number; sectionId: number; subjectId: number },
    startDate: string | null,
    endDate: string | null,
): Promise<Syllabus> {
    return (await api.put<Syllabus>("/syllabus/faculty/schedule", { startDate, endDate }, { params: assignment })).data;
}

export async function updateSyllabusMilestones(
    assignment: { academicYearId: number; gradeId: number; sectionId: number; subjectId: number },
    milestones: Array<{ key: string; title: string; targetDate: string }>,
): Promise<SyllabusMilestone[]> {
    return (await api.put<SyllabusMilestone[]>("/syllabus/faculty/milestones", { milestones }, { params: assignment })).data;
}

export async function setSyllabusTopicCompletion(topicId: number, completed: boolean, remarks?: string | null): Promise<SyllabusTopic> {
    return (await api.put<SyllabusTopic>(`/syllabus/faculty/topics/${topicId}/completion`, { completed, remarks })).data;
}

export async function getSyllabusAssignmentHistory(
    assignment: { academicYearId: number; gradeId: number; sectionId: number; subjectId: number },
    page = 0,
    size = 20,
    sortDirection: "ASC" | "DESC" = "ASC",
): Promise<SyllabusHistoryPage> {
    return (await api.get<SyllabusHistoryPage>("/syllabus/faculty/history", {
        params: { ...assignment, page, size, sortDirection },
    })).data;
}

export async function getSyllabusTopicHistory(
    topicId: number,
    page = 0,
    size = 20,
): Promise<SyllabusHistoryPage> {
    return (await api.get<SyllabusHistoryPage>(`/syllabus/faculty/topics/${topicId}/history`, {
        params: { page, size },
    })).data;
}

export async function removeSyllabusForAssignment(
    assignment: { academicYearId: number; gradeId: number; sectionId: number; subjectId: number },
): Promise<void> {
    await api.delete("/syllabus/faculty/assignment", { params: assignment });
}


/**
 * Student read-only syllabus access. The server derives the student's
 * active enrollment and authorized faculty assignment from authentication.
 */
export async function getStudentSyllabus(subjectId: number): Promise<Syllabus> {
    return (await api.get<Syllabus>(`/syllabus/student/subjects/${subjectId}`)).data;
}
