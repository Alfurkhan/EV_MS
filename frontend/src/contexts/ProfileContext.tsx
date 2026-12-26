import {
    createContext,
    useContext,
    useEffect,
    useState,
    useRef,
    type ReactNode,
} from "react";

import { getProfile, getProfilePhoto, getProfileBanner, getProfilePhotoSource, getProfileBannerSource } from "../features/auth/services/profileService";
import { useAuth } from "./AuthContext";

type Profile = {
    id: number;
    fullName: string;
    email: string;
    role?: string | null;
    countryCode: string | null;
    phoneNumber: string | null;
    createdAt: string;
    updatedAt: string;
    lastLoginAt: string;
    accountEnabled: boolean;
    termPolicyViewed: boolean;
    profileImageUrl?: string | null;
    profileImageSrc?: string | null;
    profileImageOriginalSrc?: string | null;
    profileBannerUrl?: string | null;
    profileBannerSrc?: string | null;
    profileBannerOriginalSrc?: string | null;
};

type ProfileContextType = {
    profile: Profile | null;
    loading: boolean;
    refreshProfile: () => Promise<void>;
};

const ProfileContext = createContext<ProfileContextType | null>(null);

export function ProfileProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);
    const imageObjectUrl = useRef<string | null>(null);
    const bannerObjectUrl = useRef<string | null>(null);
    const imageOriginalObjectUrl = useRef<string | null>(null);
    const bannerOriginalObjectUrl = useRef<string | null>(null);
    const { isAuthenticated, loading: authLoading } = useAuth();

    const refreshProfile = async () => {
        if (!isAuthenticated) {
            setProfile(null);
            if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
            if (bannerObjectUrl.current) URL.revokeObjectURL(bannerObjectUrl.current);
            if (imageOriginalObjectUrl.current && imageOriginalObjectUrl.current !== imageObjectUrl.current) URL.revokeObjectURL(imageOriginalObjectUrl.current);
            if (bannerOriginalObjectUrl.current && bannerOriginalObjectUrl.current !== bannerObjectUrl.current) URL.revokeObjectURL(bannerOriginalObjectUrl.current);
            imageObjectUrl.current = null;
            bannerObjectUrl.current = null;
            imageOriginalObjectUrl.current = null;
            bannerOriginalObjectUrl.current = null;
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            const data = await getProfile();
            let profileImageSrc: string | null = null;
            let profileImageOriginalSrc: string | null = null;
            let profileBannerSrc: string | null = null;
            let profileBannerOriginalSrc: string | null = null;
            if (data.profileImageUrl) {
                try {
                    const imageBlob = await getProfilePhoto();
                    profileImageSrc = URL.createObjectURL(imageBlob);
                    try { profileImageOriginalSrc = URL.createObjectURL(await getProfilePhotoSource()); }
                    catch { profileImageOriginalSrc = profileImageSrc; }
                } catch (imageError) {
                    console.warn("Could not load profile image.", imageError);
                }
            }
            if (data.profileBannerUrl) {
                try {
                    const bannerBlob = await getProfileBanner();
                    profileBannerSrc = URL.createObjectURL(bannerBlob);
                    try { profileBannerOriginalSrc = URL.createObjectURL(await getProfileBannerSource()); }
                    catch { profileBannerOriginalSrc = profileBannerSrc; }
                } catch (bannerError) {
                    console.warn("Could not load profile banner.", bannerError);
                }
            }
            if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
            if (bannerObjectUrl.current) URL.revokeObjectURL(bannerObjectUrl.current);
            if (imageOriginalObjectUrl.current && imageOriginalObjectUrl.current !== imageObjectUrl.current) URL.revokeObjectURL(imageOriginalObjectUrl.current);
            if (bannerOriginalObjectUrl.current && bannerOriginalObjectUrl.current !== bannerObjectUrl.current) URL.revokeObjectURL(bannerOriginalObjectUrl.current);
            imageObjectUrl.current = profileImageSrc;
            bannerObjectUrl.current = profileBannerSrc;
            imageOriginalObjectUrl.current = profileImageOriginalSrc;
            bannerOriginalObjectUrl.current = profileBannerOriginalSrc;
            setProfile({ ...data, profileImageSrc, profileImageOriginalSrc, profileBannerSrc, profileBannerOriginalSrc });
        } catch (error) {
            console.error(error);
            setProfile(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (authLoading) return;

        if (isAuthenticated) {
            void refreshProfile();
        } else {
            setProfile(null);
            if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
            if (bannerObjectUrl.current) URL.revokeObjectURL(bannerObjectUrl.current);
            if (imageOriginalObjectUrl.current && imageOriginalObjectUrl.current !== imageObjectUrl.current) URL.revokeObjectURL(imageOriginalObjectUrl.current);
            if (bannerOriginalObjectUrl.current && bannerOriginalObjectUrl.current !== bannerObjectUrl.current) URL.revokeObjectURL(bannerOriginalObjectUrl.current);
            imageObjectUrl.current = null;
            bannerObjectUrl.current = null;
            imageOriginalObjectUrl.current = null;
            bannerOriginalObjectUrl.current = null;
            setLoading(false);
        }
    }, [isAuthenticated, authLoading]);

    useEffect(() => () => {
        if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
        if (bannerObjectUrl.current) URL.revokeObjectURL(bannerObjectUrl.current);
        if (imageOriginalObjectUrl.current && imageOriginalObjectUrl.current !== imageObjectUrl.current) URL.revokeObjectURL(imageOriginalObjectUrl.current);
        if (bannerOriginalObjectUrl.current && bannerOriginalObjectUrl.current !== bannerObjectUrl.current) URL.revokeObjectURL(bannerOriginalObjectUrl.current);
    }, []);

    return (
        <ProfileContext.Provider
            value={{
                profile,
                loading,
                refreshProfile,
            }}
        >
            {children}
        </ProfileContext.Provider>
    );
}

export function useProfile() {
    const context = useContext(ProfileContext);

    if (!context) {
        throw new Error("useProfile must be used inside ProfileProvider");
    }

    return context;
}
