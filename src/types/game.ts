export type ServerId = 'green-valley' | 'sunny-farm' | 'blue-lake' | 'flower-town';

export type CharacterId = 'gardener_green' | 'botanist_amber' | 'ranger_teal' | 'scholar_berry';

export type WeatherType = 'sunny' | 'breezy' | 'rainy';

export type Direction = 'up' | 'down' | 'left' | 'right';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'chop'
  | 'hoe'
  | 'plant'
  | 'water'
  | 'harvest'
  | 'eat'
  | 'sleep'
  | 'fainted';

export type ItemCategory = 'tool' | 'seed' | 'crop' | 'food' | 'resource' | 'upgrade';

export type ShopId = 'seed_shop' | 'tool_shop' | 'food_shop' | 'general_store';

export interface ItemDef {
  id: string;
  name: string;
  vietnamese: string;
  ipa: string;
  category: ItemCategory;
  icon: string;
  buyPrice: number;
  sellPrice: number;
  unlockLevel: number;
  description: string;
  descriptionVi: string;
  // Tool specific
  toolKind?: 'axe' | 'hoe' | 'watering_can' | 'shovel' | 'scythe';
  toolTier?: number;
  power?: number;
  energyCost?: number;
  // Seed / Crop specific
  cropId?: CropId;
  // Food specific
  restoreEnergy?: number;
  restoreHunger?: number;
  restoreHealth?: number;
}

export type CropId =
  | 'carrot'
  | 'tomato'
  | 'potato'
  | 'corn'
  | 'strawberry'
  | 'watermelon'
  | 'pumpkin'
  | 'apple'
  | 'orange'
  | 'banana';

export interface CropDef {
  id: CropId;
  name: string;
  vietnamese: string;
  ipa: string;
  seedId: string;
  cropItemId: string;
  seedPrice: number;
  sellPrice: number;
  growSeconds: number;
  harvestYield: number;
  waterNeeded: number;
  unlockLevel: number;
  xpReward: number;
  color: string;
  accentColor: string;
  icon: string;
  exampleSentence: string;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface GardenPlot {
  id: string;
  row: number;
  col: number;
  x: number;
  y: number;
  unlocked: boolean;
  tilled: boolean;
  watered: boolean;
  fertilized: boolean;
  cropId: CropId | null;
  growthSeconds: number;
  waterReceived: number;
  stage: 0 | 1 | 2 | 3 | 4; // 0 empty, 1 seed, 2 sprout, 3 growing, 4 ripe
}

export type QuestCategory = 'daily' | 'long_term';

export interface QuestDef {
  id: string;
  title: string;
  titleVi: string;
  description: string;
  descriptionVi: string;
  category: QuestCategory;
  targetType: 'plant' | 'harvest' | 'chop' | 'learn_words' | 'talk_npc' | 'visit_house' | 'earn_coins' | 'water';
  targetKey?: string; // e.g., 'carrot', 'house_animals'
  targetCount: number;
  rewardCoins: number;
  rewardXp: number;
  rewardItemId?: string;
  rewardItemQty?: number;
  unlockLevel: number;
}

export interface QuestProgress {
  questId: string;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export type EnglishLevelBand = 'Beginner' | 'Elementary' | 'Intermediate' | 'Advanced';

export type HouseTopicId =
  | 'animals'
  | 'food'
  | 'colors'
  | 'family'
  | 'school'
  | 'jobs'
  | 'nature'
  | 'transportation'
  | 'shopping'
  | 'grammar';

export interface VocabWord {
  id: string;
  word: string;
  ipa: string;
  vietnamese: string;
  example: string;
  exampleVi: string;
  level: EnglishLevelBand;
  topic: HouseTopicId;
  emoji: string;
  sentenceParts: string[];
}

export interface BuildingDef {
  id: string;
  name: string;
  nameVi: string;
  kind: 'player_house' | 'shop' | 'english_house' | 'residential' | 'landmark';
  x: number;
  y: number;
  w: number;
  h: number;
  doorX: number;
  doorY: number;
  roofColor: string;
  wallColor: string;
  shopId?: ShopId;
  topicId?: HouseTopicId;
  npcId?: string;
  subtitle?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  roleVi: string;
  topic: string;
  topicId?: HouseTopicId;
  personality: string;
  x: number;
  y: number;
  shirtColor: string;
  hatColor: string;
  hairColor: string;
  greeting: string;
  greetingVi: string;
}

export interface WorldTree {
  id: string;
  kind: 'oak' | 'pine' | 'apple' | 'orange' | 'banana';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  regrowTimer: number; // 0 = alive, >0 = regrowing seconds left
  shakeTimer: number;
}

export interface WorldResourceNode {
  id: string;
  kind: 'stone' | 'branch';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  regrowTimer: number;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  characterId: CharacterId;
  lastServerId: ServerId;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerSaveState {
  uid: string;
  serverId: ServerId;
  displayName: string;
  characterId: CharacterId;
  coins: number;
  xp: number;
  level: number;
  energy: number;
  maxEnergy: number;
  hunger: number;
  health: number;
  day: number;
  timeOfDay: number; // minutes 0..1440
  daysWithoutSleep: number;
  weather: WeatherType;
  playerX: number;
  playerY: number;
  gardenTier: number;
  houseUpgrades: number;
  equippedSlot: number;
  wateringCanLevel: number;
  wateringCanWater: number;
  gardenPlots: GardenPlot[];
  inventory: InventorySlot[];
  learnedWords: string[];
  quests: QuestProgress[];
  discoveredAreas: string[];
  showVietnamese: boolean;
  updatedAt?: unknown;
}

export interface RemotePlayer {
  uid: string;
  displayName: string;
  characterId: CharacterId;
  level: number;
  serverId: ServerId;
  x: number;
  y: number;
  dir: Direction;
  anim: string;
  inPrivateGarden: boolean;
}

export interface LeaderboardEntry {
  uid: string;
  serverId: ServerId;
  displayName: string;
  characterId: CharacterId;
  level: number;
  coins: number;
  wordsCount: number;
  duelScore: number;
  updatedAt?: unknown;
}

export type DuelDirection = 'mixed' | 'en_to_vi' | 'vi_to_en';

export interface DuelQuestion {
  id: string;
  direction: 'en_to_vi' | 'vi_to_en';
  prompt: string;
  ipa: string;
  hint: string;
  idealAnswer: string;
  topic: string;
}

export interface DuelOpponentState {
  uid: string;
  displayName: string;
  characterId: CharacterId;
  level: number;
  score: number;
  round: number;
  finished: boolean;
}

export interface VocabBanner {
  id: string;
  word: string;
  ipa: string;
  vietnamese: string;
  context: string;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}
