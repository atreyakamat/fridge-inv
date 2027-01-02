import { apiRequest } from "./client";
import type { BoxSummary, Paginated } from "../types";

/** Every box the person is responsible for. */
export async function fetchMyBoxes(userId: number): Promise<BoxSummary[]> {
  const boxes: BoxSummary[] = [];
  for (let page = 1; ; page++) {
    const params = { responsible_user_id: userId, page, page_size: 200 };
    const res = await apiRequest<Paginated<BoxSummary>>("/boxes", { params });
    boxes.push(...res.items);
    if (!res.items.length || boxes.length >= res.total) return boxes;
  }
}
