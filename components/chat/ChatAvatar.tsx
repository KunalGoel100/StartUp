import { initials, type ChatUser } from "@/lib/chat";

const SIZES = {
  xs: { box: "h-7 w-7 text-[10px]", dot: "h-2.5 w-2.5 border-[1.5px]" },
  sm: { box: "h-11 w-11 text-sm", dot: "h-3 w-3 border-2" },
  md: { box: "h-14 w-14 text-base", dot: "h-3.5 w-3.5 border-2" },
  lg: { box: "h-24 w-24 text-2xl", dot: "h-4 w-4 border-[3px]" },
};

type ChatAvatarProps = {
  user: Pick<ChatUser, "name" | "avatarUrl">;
  size?: keyof typeof SIZES;
  online?: boolean;
};

export default function ChatAvatar({ user, size = "sm", online = false }: ChatAvatarProps) {
  const s = SIZES[size];
  return (
    <span className={`relative inline-flex shrink-0 ${s.box}`}>
      {user.avatarUrl ? (
        <img src={user.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-[#e9e4dc] to-[#d6cfc3] font-semibold text-[#5e554c]"
        >
          {initials(user.name)}
        </span>
      )}
      {online && (
        <span
          aria-label="Active now"
          className={`absolute bottom-0 right-0 ${s.dot} rounded-full border-white bg-[#1cd14f]`}
        />
      )}
    </span>
  );
}
