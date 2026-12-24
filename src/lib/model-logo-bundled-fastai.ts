import AlibabaCloud from "@lobehub/icons/es/AlibabaCloud/components/Color";
import ByteDance from "@lobehub/icons/es/ByteDance/components/Color";
import CherryStudio from "@lobehub/icons/es/CherryStudio/components/Color";
import Claude from "@lobehub/icons/es/Claude/components/Color";
import DeepSeek from "@lobehub/icons/es/DeepSeek/components/Color";
import Gemini from "@lobehub/icons/es/Gemini/components/Color";
import Meta from "@lobehub/icons/es/Meta/components/Color";
import Midjourney from "@lobehub/icons/es/Midjourney/components/Mono";
import Minimax from "@lobehub/icons/es/Minimax/components/Color";
import Moonshot from "@lobehub/icons/es/Moonshot/components/Mono";
import NanoBanana from "@lobehub/icons/es/NanoBanana/components/Color";
import OpenAI from "@lobehub/icons/es/OpenAI/components/Mono";
import Suno from "@lobehub/icons/es/Suno/components/Mono";
import XAI from "@lobehub/icons/es/XAI/components/Mono";

import { TuringLogo } from "@/components/turing-logo-fastai";

/**
 * fastai: 平台型号常用的品牌 Logo 随选择器一起打包，首次渲染就能显示。
 * 其余 Logo 仍按需下载；页面同时在下载大图、视频时，按需下载的小文件会排队很久，期间只能显示默认图标。
 */
export const fastaiBundledLogos = { AlibabaCloud, ByteDance, CherryStudio, Claude, DeepSeek, Gemini, Meta, Midjourney, Minimax, Moonshot, NanoBanana, OpenAI, Suno, TuringAI: TuringLogo, XAI };
