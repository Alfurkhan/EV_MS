import {
    createContext,
    useContext,
    useEffect,
    useState,
    useRef,
    type ReactNode,
} from "react";

import { getProfile, getProfilePhoto } from "../features/auth/services/profileService";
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
    const { isAuthenticated, loading: authLoading } = useAuth();

    const refreshProfile = async () => {
        if (!isAuthenticated) {
            setProfile(null);
            if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
            imageObjectUrl.current = null;
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            const data = await getProfile();
            let profileImageSrc: string | null = null;
            if (data.profileImageUrl) {
                try {
                    const imageBlob = await getProfilePhoto();
                    profileImageSrc = URL.createObjectURL(imageBlob);
                } catch (imageError) {
                    console.warn("Could not load profile image.", imageError);
                }
            }
            if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
            imageObjectUrl.current = profileImageSrc;
            setProfile({ ...data, profileImageSrc });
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
            imageObjectUrl.current = null;
            setLoading(false);
        }
    }, [isAuthenticated, authLoading]);

    useEffect(() => () => {
        if (imageObjectUrl.current) URL.revokeObjectURL(imageObjectUrl.current);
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
