import { Injectable } from '@angular/core';

export interface ScryfallCardSummary {
  oracleId: string;
  scryfallId: string;
  name: string;
  imageUrl: string;
  manaCost: string;
  typeLine: string;
  colorIdentity: string[];
  isGameChanger: boolean;
  isBannedCommander: boolean;
}

interface ScryfallRawCard {
  id: string;
  oracle_id?: string;
  name: string;
  mana_cost?: string;
  type_line?: string;
  color_identity?: string[];
  game_changer?: boolean;
  legalities?: Record<string, string>;
  image_uris?: { normal?: string; art_crop?: string; small?: string };
  card_faces?: Array<{
    mana_cost?: string;
    image_uris?: { normal?: string; art_crop?: string; small?: string };
  }>;
}

interface ScryfallListResponse {
  data?: ScryfallRawCard[];
  has_more?: boolean;
  next_page?: string;
}

@Injectable({ providedIn: 'root' })
export class ScryfallService {
  private readonly baseUrl = 'https://api.scryfall.com';

  private mapCard(raw: ScryfallRawCard): ScryfallCardSummary {
    const faceImg = raw.card_faces?.[0]?.image_uris?.normal ?? raw.card_faces?.[0]?.image_uris?.small;
    const img = raw.image_uris?.normal ?? raw.image_uris?.small ?? faceImg ?? '';
    const mana = raw.mana_cost ?? raw.card_faces?.[0]?.mana_cost ?? '';

    return {
      oracleId: raw.oracle_id ?? raw.id,
      scryfallId: raw.id,
      name: raw.name,
      imageUrl: img,
      manaCost: mana,
      typeLine: raw.type_line ?? '',
      colorIdentity: raw.color_identity ?? [],
      isGameChanger: Boolean(raw.game_changer),
      isBannedCommander: raw.legalities?.['commander'] === 'banned',
    };
  }

  async searchCommanders(query: string): Promise<ScryfallCardSummary[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];
    const q = `${trimmed} is:commander -is:digital`;
    return this.runSearch(q, 12);
  }

  async searchAnyCards(query: string): Promise<ScryfallCardSummary[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];
    const q = `${trimmed} -is:digital`;
    return this.runSearch(q, 15);
  }

  private async runSearch(q: string, limit: number): Promise<ScryfallCardSummary[]> {
    try {
      const url = `${this.baseUrl}/cards/search?q=${encodeURIComponent(q)}&order=edhrec`;
      const resp = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) return [];
      const json = (await resp.json()) as ScryfallListResponse;
      return (json.data ?? []).slice(0, limit).map((c) => this.mapCard(c));
    } catch {
      return [];
    }
  }

  async fetchAllPaged(query: string): Promise<ScryfallCardSummary[]> {
    const out: ScryfallCardSummary[] = [];
    let nextUrl: string | null = `${this.baseUrl}/cards/search?q=${encodeURIComponent(query)}`;

    while (nextUrl) {
      const resp = await fetch(nextUrl, {
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        if (resp.status === 404) break;
        throw new Error(`Scryfall HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as ScryfallListResponse;
      for (const raw of json.data ?? []) {
        out.push(this.mapCard(raw));
      }
      if (json.has_more && json.next_page) {
        nextUrl = json.next_page;
        await new Promise((r) => setTimeout(r, 120));
      } else {
        nextUrl = null;
      }
    }

    return out;
  }

  async fetchOfficialBanAndGameChangers(): Promise<{
    bannedCommander: ScryfallCardSummary[];
    gameChangers: ScryfallCardSummary[];
  }> {
    const bannedQuery =
      'banned:commander -is:digital -t:conspiracy -t:phenomenon -t:plane -t:scheme -t:vanguard -t:attraction -t:contraption -t:stickers -o:"playing for ante"';
    const bannedCommander = await this.fetchAllPaged(bannedQuery);
    await new Promise((r) => setTimeout(r, 120));
    const gameChangers = await this.fetchAllPaged('is:gamechanger');
    return { bannedCommander, gameChangers };
  }
}
