import { initials, type ChatUser } from "@/lib/chat";

type ChatAvatarProps = {
  user: ChatUser;
  size?: "sm" | "md";
  showPresence?: boolean;
};

export default function ChatAvatar({ user, size = "md", showPresence = true }: ChatAvatarProps) {
  const box = size === "sm" ? "h-9 w-9 text-xs" : "h-11 w-11 text-sm";
  const dot = size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3";

  return (
    <span className={`relative inline-flex shrink-0 ${box}`}>
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt=""
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center rounded-full bg-[#e7ddd3] font-semibold text-[#5e554c]"
        >
          {initials(user.name)}
        </span>
      )}
      {showPresence && (
        <span
          aria-hidden="true"
          className={`absolute bottom-0 right-0 ${dot} rounded-full border-2 border-white ${
            user.isOnline ? "bg-[#3f9b5b]" : "bg-[#c3c7bf]"
          }`}
        />
      )}
    </span>
  );
}
