import api from "../../../api/axios";

export const getProfile = async () => {
    const response = await api.get("/user/profile");
    return response.data;
};

export const updateProfile = async (data: {
    fullName: string;
    countryCode: string;
    phoneNumber: string;
}) => {

    const response = await api.put("/user/profile", data);

    return response.data;

};

export const acceptTermsAndConditions = async () => {

    await api.put("/user/terms/accept");

};

export const uploadProfilePhoto = async (file: File, sourceFile: File) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("sourceFile", sourceFile);
    const response = await api.post("/user/profile/photo", formData, {
        headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
};

export const removeProfilePhoto = async () => {
    await api.delete("/user/profile/photo");
};

export const getProfilePhotoSource = async (): Promise<Blob> => {
    const response = await api.get("/user/profile/photo/source", { responseType: "blob" });
    return response.data as Blob;
};

export const getProfilePhoto = async (): Promise<Blob> => {
    const response = await api.get("/user/profile/photo", {
        responseType: "blob",
    });
    return response.data as Blob;
};

export const uploadProfileBanner = async (file: File, sourceFile: File) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("sourceFile", sourceFile);
    const response = await api.post("/user/profile/banner", formData, {
        headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
};

export const removeProfileBanner = async () => {
    await api.delete("/user/profile/banner");
};

export const getProfileBannerSource = async (): Promise<Blob> => {
    const response = await api.get("/user/profile/banner/source", { responseType: "blob" });
    return response.data as Blob;
};

export const getProfileBanner = async (): Promise<Blob> => {
    const response = await api.get("/user/profile/banner", { responseType: "blob" });
    return response.data as Blob;
};
