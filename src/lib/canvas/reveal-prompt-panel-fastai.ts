// fastai: 画布 - 节点下方的生成面板超出窗口时，算出画布要上移多少才能看到生成按钮。

const BOTTOM_MARGIN = 16;

/** 返回上移的像素（0 表示不用动）。面板比可用高度还高时以露出底部的生成按钮为准。 */
export function promptPanelShift(panel: { top: number; bottom: number }, container: { top: number; bottom: number }) {
    // 面板整个在窗口外：用户已经把画布移走，不拉回来。
    if (panel.top >= container.bottom || panel.bottom <= container.top) return 0;
    return Math.max(0, Math.round(panel.bottom - (container.bottom - BOTTOM_MARGIN)));
}
