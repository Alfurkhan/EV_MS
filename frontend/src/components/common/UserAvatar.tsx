import { useEffect, useState } from "react";
import api from "../../api/axios";

type UserAvatarProps = {
    name: string;
    imageUrl?: string | null;
    className?: string;
    imageClassName?: string;
};

export default function UserAvatar({
    name,
    imageUrl,
    className = "h-10 w-10",
    imageClassName = "object-cover",
}: UserAvatarProps) {
    const [imageSrc, setImageSrc] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        let objectUrl: string | null = null;
        setImageSrc(null);
        if (!imageUrl) return;

        api.get(imageUrl, { responseType: "blob" })
            .then(response => {
                if (cancelled) return;
                objectUrl = URL.createObjectURL(response.data as Blob);
                setImageSrc(objectUrl);
            })
            .catch(() => { if (!cancelled) setImageSrc(null); });

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [imageUrl]);

    const initials = name.trim().split(/\s+/).slice(0, 2)
        .map(part => part.charAt(0).toUpperCase()).join("") || "U";

    return (
        <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-sm font-semibold text-brand ${className}`} aria-label={name} title={name}>
            {imageSrc ? <img src={imageSrc} alt={name} className={`h-full w-full ${imageClassName}`} /> : initials}
        </div>
    );
}
