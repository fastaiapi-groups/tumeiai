// fastai：侧边栏账号区不露完整邮箱，只显示昵称；没有昵称时显示打码邮箱（如 web***@gmail.com）。

type AccountLike = { displayName?: string; username?: string; email?: string };

/** 邮箱打码：本地部分保留前 3 个字符（不足时保留 1 个），域名原样保留。 */
export function maskEmailFastai(email: string): string {
    const value = email.trim();
    const at = value.lastIndexOf("@");
    if (at <= 0 || at === value.length - 1) return value.length > 3 ? `${value.slice(0, 3)}***` : "***";
    const local = value.slice(0, at);
    const keep = local.length > 3 ? 3 : 1;
    return `${local.slice(0, keep)}***${value.slice(at)}`;
}

/** 账号区显示名：昵称优先；没有昵称时用打码邮箱，再退回用户名（形如邮箱的用户名同样打码）。 */
export function accountDisplayNameFastai(user: AccountLike): string {
    const displayName = user.displayName?.trim();
    if (displayName && !displayName.includes("@")) return displayName;
    const email = user.email?.trim() || (displayName?.includes("@") ? displayName : "");
    if (email) return maskEmailFastai(email);
    const username = user.username?.trim() || "";
    return username.includes("@") ? maskEmailFastai(username) : username;
}
