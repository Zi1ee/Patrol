package com.patrol;

import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class RewardGrowthTest {
    @Test void openingRewardsStayUnchanged() {
        for (int level = 1; level <= 5; level++) {
            assertThat(RewardGrowth.chapterGrowth(level, 16)).isEqualTo(level * 16);
            assertThat(RewardGrowth.chapterGrowth(level, 6)).isEqualTo(level * 6);
        }
        for (int kills = 0; kills <= 4; kills++) {
            assertThat(RewardGrowth.survivalGold(kills, 150)).isEqualTo(80 + kills * 34 + 150);
            assertThat(RewardGrowth.survivalXp(kills)).isEqualTo(80 + kills * 22);
        }
    }

    @Test void repeatedGrowthStaysMonotoneAndBounded() {
        assertThat(RewardGrowth.chapterGrowth(30, 16)).isEqualTo(280);
        assertThat(RewardGrowth.chapterGrowth(30, 6)).isEqualTo(105);
        assertThat(RewardGrowth.chapterGrowth(30, 56) + 1250).isEqualTo(2230);
        for (int k = 4; k <= 100; k++) {
            assertThat(RewardGrowth.survivalGold(k + 1, 500) - RewardGrowth.survivalGold(k, 500)).isBetween(0, 14);
            assertThat(RewardGrowth.survivalXp(k + 1) - RewardGrowth.survivalXp(k)).isBetween(0, 10);
        }
        assertThat(RewardGrowth.survivalGold(Integer.MAX_VALUE,Integer.MAX_VALUE)).isEqualTo(750);
        assertThat(RewardGrowth.survivalXp(Integer.MAX_VALUE)).isEqualTo(270);
    }
}
