import api from "../../../api/axios";

export interface AdminYearOption { id: number; name: string; active: boolean }
export interface AdminGradeOption { id: number; name: string; academicYearId: number }
export interface AdminSectionOption { id: number; name: string; gradeId: number }
export interface AdminFacultyOption { id: number; name: string }
export interface AdminSubjectProgress {
    academicYearId: number; gradeId: number; sectionId: number; subjectId: number;
    academicYearName: string; gradeName: string; sectionName: string;
    subjectName: string; subjectCode: string; assignedFacultyCount: number;
    uploadedSyllabusCount: number; completedItems: number; totalItems: number;
    completionPercentage: number; facultyNames: string[];
}
export interface AdminSyllabusOverview {
    academicYears: AdminYearOption[]; grades: AdminGradeOption[]; sections: AdminSectionOption[]; faculties: AdminFacultyOption[];
    subjects: AdminSubjectProgress[]; completionPercentage: number; completedItems: number;
    totalItems: number; assignedFacultyCount: number; uploadedSyllabusCount: number;
}
export interface AdminUnitProgress {
    unitTitle: string; facultyName: string; completedItems: number; totalItems: number; completionPercentage: number;
}
export interface AdminSubjectDetails {
    academicYearId: number; academicYearName: string; gradeId: number; gradeName: string;
    sectionId: number; sectionName: string; subjectId: number; subjectName: string;
    completionPercentage: number; completedItems: number; totalItems: number;
    uploadedSyllabusCount: number; assignedFacultyCount: number; facultyNames: string[];
    units: AdminUnitProgress[];
}
export interface AdminHistoryItem {
    id: number; facultyId: number; facultyName: string; academicYearId: number; academicYearName: string;
    gradeId: number; gradeName: string; sectionId: number; sectionName: string;
    subjectId: number; subjectName: string; actionType: "COMPLETED" | "REOPENED" | "REMARKS_UPDATED";
    unitTitle: string | null; topicTitle: string; topicNumbering: string | null;
    previousCompleted: boolean; newCompleted: boolean; previousRemarks: string | null;
    newRemarks: string | null; occurredAt: string;
}
export interface AdminHistoryPage {
    items: AdminHistoryItem[]; page: number; size: number; totalElements: number; totalPages: number;
}
export async function getAdminSyllabusOverview(params: {
    academicYearId?: number; gradeId?: number; sectionId?: number;
} = {}): Promise<AdminSyllabusOverview> {
    return (await api.get<AdminSyllabusOverview>("/syllabus/admin/overview", { params })).data;
}
export async function getAdminSyllabusSubjectDetails(params: {
    academicYearId: number; gradeId: number; sectionId: number; subjectId: number;
}): Promise<AdminSubjectDetails> {
    const { subjectId, ...filters } = params;
    return (await api.get<AdminSubjectDetails>(`/syllabus/admin/subjects/${subjectId}/details`, { params: filters })).data;
}
export async function getAdminSyllabusHistory(params: {
    academicYearId?: number; gradeId?: number; sectionId?: number; subjectId?: number; facultyId?: number;
    actionType?: string; page?: number; size?: number; sortDirection?: "ASC" | "DESC";
} = {}): Promise<AdminHistoryPage> {
    return (await api.get<AdminHistoryPage>("/syllabus/admin/history", { params })).data;
}
