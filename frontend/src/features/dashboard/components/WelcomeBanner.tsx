import { useProfile } from "../../../contexts/ProfileContext";
import { Moon, Sun, Sunrise } from "lucide-react";

export default function WelcomeBanner() {
    const { profile, loading } = useProfile();

    const hour = new Date().getHours();

    const greeting =
        hour < 12
            ? "Good Morning"
            : hour < 18
                ? "Good Afternoon"
                : "Good Evening";

    const GreetingIcon = hour < 12 ? Sunrise : hour < 18 ? Sun : Moon;

    const displayName = loading
        ? "User"
        : profile?.fullName || "User";

    return (
        <section
            className="relative isolate overflow-hidden rounded-3xl p-7 text-white shadow-lg sm:p-8"
            style={{
                backgroundImage:
                    "linear-gradient(110deg, var(--ev-primary), color-mix(in srgb, var(--ev-primary) 72%, var(--ev-accent)))",
            }}
        >
            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 -z-10 h-56 w-56 rounded-full border border-white/10" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-8 -z-10 h-40 w-40 rounded-full border border-white/10" />

            <div className="flex items-start justify-between gap-5">
                <div className="min-w-0">
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            {greeting}
                        </h1>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/15">
                            <GreetingIcon size={23} strokeWidth={1.8} />
                        </span>
                    </div>

                    <p className="mt-2 text-base text-white/95 sm:text-lg">
                        Welcome back, {displayName}.
                    </p>

                    <p className="mt-1 text-sm text-white/80 sm:text-base">
                        Here's what's happening in your school today.
                    </p>
                </div>
            </div>
        </section>
    );
}
