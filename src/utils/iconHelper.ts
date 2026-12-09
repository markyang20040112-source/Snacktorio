import itemIconsData from '../data/itemIcons.json';
import { dataService } from '../services/dataService';
import { ITEM_ACTION_PREFIX } from '../core/actionVerbs';

const itemIcons: Record<string, string> = itemIconsData as Record<string, string>;

// 依 dataService.getRevision() 快取終端料理禁用名單、自訂圖示表與已解析 URL
let cachedRevision = -1;
let cachedTerminalRecipes = new Set<string>();
let cachedCustomMap: Record<string, string> = {};
let cachedResolvedUrls = new Map<string, string | undefined>();

function getRevisionCaches() {
  const rev = dataService.getRevision();
  if (rev !== cachedRevision) {
    cachedRevision = rev;
    cachedTerminalRecipes = new Set(dataService.getRecipes().map(r => r.name));
    cachedCustomMap = dataService.getCustomIconMap();
    cachedResolvedUrls = new Map<string, string | undefined>();
  }
  return {
    terminalRecipes: cachedTerminalRecipes,
    customMap: cachedCustomMap,
    resolvedUrls: cachedResolvedUrls
  };
}

// Special direct process and alias mappings（只保留「無法由 itemIcons + 去動詞前綴自動解析」的工序）
const DIRECT_PROCESS_ALIASES: Record<string, string> = {
  '終端組裝': '自動廚師機.png',
  '絞碎史萊姆': '史萊姆肉餡.png',
  '混合麵團': '義大利麵團.png',
  '水煮義大利麵': '煮熟的義大利麵.png',
  '水煮通心粉': '煮熟的通心粉.png',
  '發電熔爐': '虛空熔爐.png',
};

/**
 * Returns the resolved icon URL for an item or machine.
 * Supports custom uploaded Data URLs (data:image/...), static icon assets,
 * or 'none' to explicitly indicate no icon should be shown.
 */
export function getItemIcon(name: string, customIcon?: string): string | undefined {
  if (customIcon === 'none') {
    return undefined;
  }
  if (customIcon && customIcon.trim()) {
    return customIcon.trim();
  }

  const cleanName = name ? name.trim() : '';
  if (!cleanName) return undefined;

  const { terminalRecipes, customMap, resolvedUrls } = getRevisionCaches();
  const cacheKey = `${customMap[cleanName] ? 'c:' : ''}${cleanName}`;
  if (resolvedUrls.has(cacheKey)) {
    return resolvedUrls.get(cacheKey);
  }

  const resolveForCleanName = (): string | undefined => {
    // 鐵律檢核：終端料理食譜嚴禁模糊匹配任何圖標
    if (terminalRecipes.has(cleanName)) {
      return undefined;
    }

    // 0. Check dynamic custom icon from dataService (user uploaded photos)
    if (customMap[cleanName]) {
      return customMap[cleanName];
    }

    const formatUrl = (filename: string) =>
      `${import.meta.env?.BASE_URL ?? '/'}icons/${encodeURIComponent(filename)}`;

    // 1. Direct process alias lookup
    if (DIRECT_PROCESS_ALIASES[cleanName]) {
      return formatUrl(DIRECT_PROCESS_ALIASES[cleanName]);
    }

    // 2. Direct match in itemIcons
    if (itemIcons[cleanName]) {
      return formatUrl(itemIcons[cleanName]);
    }

    // 3. Stripped name without brackets or descriptors (e.g. "收割機 (底料專供)" -> "收割機", "攪拌蟑螂奶(奶油專線)" -> "攪拌蟑螂奶")
    //    名稱寫法已在資料庫統一（莎莎、菠蘿、混合…），不再做異體字轉換
    const baseName = cleanName.replace(/\s*[\(\[（【].*?[\)\]）】]\s*/g, '').trim();
    if (DIRECT_PROCESS_ALIASES[baseName]) {
      return formatUrl(DIRECT_PROCESS_ALIASES[baseName]);
    }
    if (baseName && itemIcons[baseName]) {
      return formatUrl(itemIcons[baseName]);
    }

    // 4. Extended action verb prefix stripping（動詞清單見 core/actionVerbs.ts 的 ITEM_ACTION_PREFIX）
    const strippedAction = baseName.replace(ITEM_ACTION_PREFIX, '').trim();

    if (strippedAction) {
      if (DIRECT_PROCESS_ALIASES[strippedAction]) {
        return formatUrl(DIRECT_PROCESS_ALIASES[strippedAction]);
      }
      if (itemIcons[strippedAction]) {
        return formatUrl(itemIcons[strippedAction]);
      }

      // Try prepending '生' (e.g. "鷹身女妖肉" -> "生鷹身女妖肉", "通心粉" -> "生通心粉")
      const rawForm = `生${strippedAction}`;
      if (itemIcons[rawForm]) {
        return formatUrl(itemIcons[rawForm]);
      }

      // Try prepending '煮熟的' (e.g. "義大利麵" -> "煮熟的義大利麵", "千層麵皮" -> "煮熟的千層麵皮")
      const cookedForm = `煮熟的${strippedAction}`;
      if (itemIcons[cookedForm]) {
        return formatUrl(itemIcons[cookedForm]);
      }

      // Try stripping state ("生", "熟", "煮熟的", "炸過的")
      const strippedState = strippedAction.replace(/^(生|熟|煮熟的|炸過的)/, '').trim();
      if (strippedState && itemIcons[strippedState]) {
        return formatUrl(itemIcons[strippedState]);
      }
      if (strippedState && itemIcons[`生${strippedState}`]) {
        return formatUrl(itemIcons[`生${strippedState}`]);
      }
      if (strippedState && itemIcons[`煮熟的${strippedState}`]) {
        return formatUrl(itemIcons[`煮熟的${strippedState}`]);
      }

      // Substring / fuzzy match fallback
      for (const [k, v] of Object.entries(itemIcons)) {
        if (k.includes(strippedAction) || strippedAction.includes(k)) {
          return formatUrl(v);
        }
      }
    }

    return undefined;
  };

  const resolved = resolveForCleanName();
  resolvedUrls.set(cacheKey, resolved);
  return resolved;
}

/**
 * Returns the default system library icon for an item name, ignoring custom overrides.
 */
export function getDefaultIcon(name: string): string | undefined {
  return getItemIcon(name, undefined);
}

export interface AvailableIcon {
  name: string;
  url: string;
  isCustom?: boolean;
  category?: string;
}

/**
 * Get all available icon entries (combining user-uploaded custom photos and system library icons)
 */
export function getAllAvailableIcons(): AvailableIcon[] {
  const result: AvailableIcon[] = [];
  const { customMap } = getRevisionCaches();
  const seen = new Set<string>();

  // 1. Add all custom uploaded icons first
  for (const [name, url] of Object.entries(customMap)) {
    result.push({
      name,
      url,
      isCustom: true,
      category: '自訂上傳'
    });
    seen.add(name);
  }

  // 2. Add all native game icons
  for (const [name, filename] of Object.entries(itemIcons)) {
    const url = `${import.meta.env.BASE_URL}icons/${encodeURIComponent(filename)}`;
    if (!seen.has(name)) {
      result.push({
        name,
        url,
        isCustom: false,
        category: '遊戲原生'
      });
      seen.add(name);
    }
  }

  return result;
}
