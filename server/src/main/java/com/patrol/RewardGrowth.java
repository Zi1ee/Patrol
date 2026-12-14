package com.patrol;

/** Pure economic curves; they apply only to a new verified settlement. */
final class RewardGrowth {
    private RewardGrowth() {}

    static int chapterGrowth(int level, int step) {
        int n = Math.max(0, Math.min(30, level));
        return Math.min(n, 5) * step + Math.max(0, n - 5) * step / 2;
    }

    private static int cappedKills(int kills, int initial, int late, int cap) {
        int n = Math.max(0, kills);
        return (int)Math.min(cap, Math.min(4, n) * initial + (long)Math.max(0, n - 4) * late);
    }

    static int survivalGold(int kills, int recoveredValue) {
        int value = Math.max(0, recoveredValue);
        long loot = Math.min(200, value) + (long)Math.max(0, value - 200) * 3 / 5;
        return 80 + cappedKills(kills, 34, 14, 220) + (int)Math.min(450, loot);
    }

    static int survivalXp(int kills) {
        return 80 + cappedKills(kills, 22, 10, 190);
    }
}
