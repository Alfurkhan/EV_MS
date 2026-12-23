import { Link } from "react-router-dom";
import { User, Settings, LogOut } from "lucide-react";

import { useProfile } from "../../contexts/ProfileContext";
import { useAuth } from "../../contexts/AuthContext";

type Props = {
    onClose: () => void;
};

export default function UserMenu({ onClose }: Props) {
    const { profile } = useProfile();
    const { logout } = useAuth();

    return (
        <div className="absolute right-0 mt-3 w-72 rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden z-50">

            {/* User Info */}
            <div className="px-5 py-4 border-b">

                <div className="mb-3 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-brand text-lg font-bold text-white">
                    {profile?.profileImageSrc ? (
                        <img src={profile.profileImageSrc} alt="" className="h-full w-full object-cover" />
                    ) : (
                        profile?.fullName?.charAt(0).toUpperCase() || "U"
                    )}
                </div>

                <h3 className="font-semibold text-slate-800">
                    {profile?.fullName}
                </h3>

                <p className="text-sm text-slate-500">
                    {profile?.email}
                </p>

            </div>

            {/* Menu */}

            <Link
                to="/profile"
                onClick={onClose}
                className="flex items-center gap-3 px-5 py-3 hover:bg-slate-100 transition"
            >
                <User size={18} />
                View Profile
            </Link>

            <Link
                to="/settings"
                onClick={onClose}
                className="flex items-center gap-3 px-5 py-3 hover:bg-slate-100 transition"
            >
                <Settings size={18} />
                Settings
            </Link>

            <button
                onClick={() => {
                    onClose();
                    logout();
                }}
                className="w-full flex items-center gap-3 px-5 py-3 text-red-600 hover:bg-red-50 transition"
            >
                <LogOut size={18} />
                Logout
            </button>

        </div>
    );
}