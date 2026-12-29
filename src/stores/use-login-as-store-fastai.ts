// fastai: 管理员以客户身份登录的状态，随 /auth/session 下发；普通登录时为 null。
import { create } from "zustand";

export type LoginAsInfo = { adminName: string; expiresAt: string };

export const useLoginAsStore = create<{ info: LoginAsInfo | null }>(() => ({ info: null }));
