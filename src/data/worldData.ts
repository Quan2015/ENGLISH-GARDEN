import { BuildingDef, GardenPlot, NpcDef, WorldResourceNode, WorldTree } from '../types/game';

export const WORLD_WIDTH = 5200;
export const WORLD_HEIGHT = 4000;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Roads & paths across the 5200x4000 world
export const ROADS: { x: number; y: number; w: number; h: number; style: 'avenue' | 'trail' }[] = [
  // Main East-West Avenue (connects Homestead -> Plaza -> Bridge 2 -> East Meadows)
  { x: 640, y: 1870, w: 4160, h: 110, style: 'avenue' },
  // North-South Avenue through Village Plaza
  { x: 2330, y: 540, w: 110, h: 2800, style: 'avenue' },
  // Northern Boulevard (Houses 1..4)
  { x: 1880, y: 830, w: 2660, h: 85, style: 'avenue' },
  // Southern Lakeview Road (Houses 8..10)
  { x: 1880, y: 2810, w: 2660, h: 85, style: 'avenue' },
  // East Village Vertical Avenue (Houses 3..7, 10)
  { x: 3680, y: 540, w: 95, h: 3100, style: 'avenue' },
  // Homestead Entry Path
  { x: 760, y: 1680, w: 90, h: 280, style: 'trail' },
  // Orchard & Windmill Forest Trails
  { x: 860, y: 920, w: 1020, h: 68, style: 'trail' },
  { x: 1650, y: 920, w: 68, h: 980, style: 'trail' },
  { x: 860, y: 2000, w: 68, h: 1150, style: 'trail' },
];

// Emerald River flowing North-South + Blue Lake in SE
export const WATER_BODIES: { x: number; y: number; w: number; h: number; kind: 'river' | 'lake' }[] = [
  { x: 3260, y: 0, w: 190, h: 4000, kind: 'river' },
  { x: 3440, y: 2380, w: 1120, h: 780, kind: 'lake' },
];

// Bridges crossing the river (walkable!)
export const BRIDGES: Rect[] = [
  { x: 3230, y: 810, w: 250, h: 125 },   // North Bridge
  { x: 3230, y: 1850, w: 250, h: 150 },  // Central Main Bridge
  { x: 3230, y: 2790, w: 250, h: 125 },  // South Bridge
];

// Player Garden Boundary (Private Zone)
export const GARDEN_BOUNDS: Rect = {
  x: 620,
  y: 1420,
  w: 980,
  h: 880,
};

export function createInitialGardenPlots(): GardenPlot[] {
  const plots: GardenPlot[] = [];
  const startX = 960;
  const startY = 1710;
  const size = 68;
  const gap = 10;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const index = r * 6 + c;
      plots.push({
        id: `plot_${r}_${c}`,
        row: r,
        col: c,
        x: startX + c * (size + gap),
        y: startY + r * (size + gap),
        unlocked: index < 12, // First 2 rows (12 plots) unlocked at Tier 1
        tilled: index < 2, // 2 starter plots already tilled for welcoming UX
        watered: false,
        fertilized: false,
        cropId: null,
        growthSeconds: 0,
        waterReceived: 0,
        stage: 0,
      });
    }
  }
  return plots;
}

export const BUILDINGS: BuildingDef[] = [
  // Player Private Farmhouse
  {
    id: 'player_house',
    name: 'Your Farmhouse',
    nameVi: 'Ngôi nhà của bạn',
    kind: 'player_house',
    x: 690,
    y: 1450,
    w: 210,
    h: 170,
    doorX: 795,
    doorY: 1635,
    roofColor: '#b45309',
    wallColor: '#fef3c7',
    subtitle: 'Sleep & Upgrade',
  },
  // 4 Distinct Shops in Village Plaza
  {
    id: 'shop_seed',
    name: 'Seed Shop',
    nameVi: 'Cửa hàng Hạt giống',
    kind: 'shop',
    shopId: 'seed_shop',
    x: 1960,
    y: 1510,
    w: 220,
    h: 170,
    doorX: 2070,
    doorY: 1695,
    roofColor: '#15803d',
    wallColor: '#f0fdf4',
    npcId: 'npc_seed_seller',
    subtitle: 'Seeds & Saplings',
  },
  {
    id: 'shop_tool',
    name: 'Tool Shop',
    nameVi: 'Cửa hàng Công cụ',
    kind: 'shop',
    shopId: 'tool_shop',
    x: 2270,
    y: 1510,
    w: 220,
    h: 170,
    doorX: 2380,
    doorY: 1695,
    roofColor: '#475569',
    wallColor: '#f1f5f9',
    npcId: 'npc_blacksmith',
    subtitle: 'Axes, Hoes & Cans',
  },
  {
    id: 'shop_food',
    name: 'Food Shop',
    nameVi: 'Cửa hàng Thức ăn',
    kind: 'shop',
    shopId: 'food_shop',
    x: 2580,
    y: 1510,
    w: 220,
    h: 170,
    doorX: 2690,
    doorY: 1695,
    roofColor: '#dc2626',
    wallColor: '#fef2f2',
    npcId: 'npc_chef',
    subtitle: 'Bakery & Drinks',
  },
  {
    id: 'shop_general',
    name: 'General Store',
    nameVi: 'Cửa hàng Tạp hóa',
    kind: 'shop',
    shopId: 'general_store',
    x: 2560,
    y: 2090,
    w: 240,
    h: 180,
    doorX: 2680,
    doorY: 2285,
    roofColor: '#7c3aed',
    wallColor: '#f5f3ff',
    npcId: 'npc_merchant',
    subtitle: 'Sell Crops & Supplies',
  },

  // 10 Themed English Learning Houses
  {
    id: 'house_animals',
    name: 'House of Animals',
    nameVi: 'Ngôi nhà Động vật',
    kind: 'english_house',
    topicId: 'animals',
    x: 1960,
    y: 540,
    w: 220,
    h: 175,
    doorX: 2070,
    doorY: 730,
    roofColor: '#d97706',
    wallColor: '#fffbeb',
    npcId: 'npc_animals',
    subtitle: 'Topic: Animals',
  },
  {
    id: 'house_food',
    name: 'House of Food',
    nameVi: 'Ngôi nhà Đồ ăn',
    kind: 'english_house',
    topicId: 'food',
    x: 2560,
    y: 540,
    w: 220,
    h: 175,
    doorX: 2670,
    doorY: 730,
    roofColor: '#e11d48',
    wallColor: '#fff1f2',
    npcId: 'npc_food',
    subtitle: 'Topic: Food',
  },
  {
    id: 'house_colors',
    name: 'House of Colors',
    nameVi: 'Ngôi nhà Màu sắc',
    kind: 'english_house',
    topicId: 'colors',
    x: 3820,
    y: 540,
    w: 220,
    h: 175,
    doorX: 3930,
    doorY: 730,
    roofColor: '#db2777',
    wallColor: '#fdf2f8',
    npcId: 'npc_colors',
    subtitle: 'Topic: Colors',
  },
  {
    id: 'house_family',
    name: 'House of Family',
    nameVi: 'Ngôi nhà Gia đình',
    kind: 'english_house',
    topicId: 'family',
    x: 4320,
    y: 540,
    w: 220,
    h: 175,
    doorX: 4430,
    doorY: 730,
    roofColor: '#ea580c',
    wallColor: '#fff7ed',
    npcId: 'npc_family',
    subtitle: 'Topic: Family',
  },
  {
    id: 'house_school',
    name: 'House of School',
    nameVi: 'Ngôi nhà Trường học',
    kind: 'english_house',
    topicId: 'school',
    x: 3840,
    y: 1240,
    w: 230,
    h: 180,
    doorX: 3955,
    doorY: 1435,
    roofColor: '#2563eb',
    wallColor: '#eff6ff',
    npcId: 'npc_school',
    subtitle: 'Topic: School',
  },
  {
    id: 'house_jobs',
    name: 'House of Jobs',
    nameVi: 'Ngôi nhà Nghề nghiệp',
    kind: 'english_house',
    topicId: 'jobs',
    x: 4340,
    y: 1240,
    w: 230,
    h: 180,
    doorX: 4455,
    doorY: 1435,
    roofColor: '#0d9488',
    wallColor: '#f0fdfa',
    npcId: 'npc_jobs',
    subtitle: 'Topic: Jobs',
  },
  {
    id: 'house_nature',
    name: 'House of Nature',
    nameVi: 'Ngôi nhà Thiên nhiên',
    kind: 'english_house',
    topicId: 'nature',
    x: 3840,
    y: 1990,
    w: 230,
    h: 180,
    doorX: 3955,
    doorY: 2185,
    roofColor: '#16a34a',
    wallColor: '#f0fdf4',
    npcId: 'npc_nature',
    subtitle: 'Topic: Nature',
  },
  {
    id: 'house_transportation',
    name: 'House of Transportation',
    nameVi: 'Ngôi nhà Giao thông',
    kind: 'english_house',
    topicId: 'transportation',
    x: 1960,
    y: 2940,
    w: 240,
    h: 180,
    doorX: 2080,
    doorY: 3135,
    roofColor: '#0284c7',
    wallColor: '#f0f9ff',
    npcId: 'npc_transport',
    subtitle: 'Topic: Transport',
  },
  {
    id: 'house_shopping',
    name: 'House of Shopping',
    nameVi: 'Ngôi nhà Mua sắm',
    kind: 'english_house',
    topicId: 'shopping',
    x: 2560,
    y: 2940,
    w: 230,
    h: 180,
    doorX: 2675,
    doorY: 3135,
    roofColor: '#9333ea',
    wallColor: '#faf5ff',
    npcId: 'npc_shopping',
    subtitle: 'Topic: Shopping',
  },
  {
    id: 'house_grammar',
    name: 'House of Grammar',
    nameVi: 'Ngôi nhà Ngữ pháp',
    kind: 'english_house',
    topicId: 'grammar',
    x: 4220,
    y: 3360,
    w: 240,
    h: 185,
    doorX: 4340,
    doorY: 3560,
    roofColor: '#4f46e5',
    wallColor: '#eef2ff',
    npcId: 'npc_grammar',
    subtitle: 'Topic: Grammar',
  },

  // Residential cottages & Exploration Landmarks
  {
    id: 'res_cottage_1',
    name: 'Willow Cottage',
    nameVi: 'Nhà dân Willow',
    kind: 'residential',
    x: 1960,
    y: 2100,
    w: 190,
    h: 155,
    doorX: 2055,
    doorY: 2270,
    roofColor: '#78716c',
    wallColor: '#fafaf9',
    subtitle: 'Village Home',
  },
  {
    id: 'landmark_windmill',
    name: 'Ancient Windmill',
    nameVi: 'Cối xay gió cổ',
    kind: 'landmark',
    x: 1560,
    y: 780,
    w: 170,
    h: 190,
    doorX: 1645,
    doorY: 985,
    roofColor: '#92400e',
    wallColor: '#fde68a',
    subtitle: 'Discovery Landmark',
  },
  {
    id: 'landmark_observatory',
    name: 'Botanical Observatory',
    nameVi: 'Đài quan sát Thực vật',
    kind: 'landmark',
    x: 4680,
    y: 1760,
    w: 210,
    h: 190,
    doorX: 4785,
    doorY: 1965,
    roofColor: '#0f766e',
    wallColor: '#ecfeff',
    subtitle: 'Discovery Landmark',
  },
];

export const WATER_WELL = { x: 755, y: 1810, r: 34 };
export const SHIPPING_BIN = { x: 1475, y: 1650, w: 64, h: 52 };

export const NPCS: NpcDef[] = [
  {
    id: 'npc_farmer',
    name: 'Farmer Barnaby',
    role: 'Master Gardener',
    roleVi: 'Bác nông dân Barnaby',
    topic: 'Gardening & Crops',
    personality: 'Warm, encouraging old farmer who loves helping beginners practice English.',
    x: 1770,
    y: 1840,
    shirtColor: '#2e7d4f',
    hatColor: '#d9a45b',
    hairColor: '#9ca3af',
    greeting: 'Hello there, young gardener! What are you growing in your garden today?',
    greetingVi: 'Xin chào người làm vườn trẻ! Hôm nay bạn đang trồng cây gì trong vườn vậy?',
  },
  {
    id: 'npc_seed_seller',
    name: 'Lily',
    role: 'Seed Shopkeeper',
    roleVi: 'Chủ tiệm hạt giống Lily',
    topic: 'Seeds & Planting',
    personality: 'Cheerful florist and seed specialist.',
    x: 2070,
    y: 1735,
    shirtColor: '#16a34a',
    hatColor: '#fde047',
    hairColor: '#92400e',
    greeting: 'Welcome to the Seed Shop! Which seeds would you like to plant?',
    greetingVi: 'Chào mừng đến Cửa hàng Hạt giống! Bạn muốn trồng loại hạt nào?',
  },
  {
    id: 'npc_blacksmith',
    name: 'Hugo',
    role: 'Tool Maker',
    roleVi: 'Thợ rèn công cụ Hugo',
    topic: 'Gardening Tools & Woodcraft',
    personality: 'Sturdy, friendly craftsman who teaches tool vocabulary.',
    x: 2380,
    y: 1735,
    shirtColor: '#475569',
    hatColor: '#1e293b',
    hairColor: '#3f2e21',
    greeting: 'Need a sharper axe or a sturdy hoe? Let us talk about tools!',
    greetingVi: 'Cần một chiếc rìu bén hơn hay chiếc cuốc chắc chắn? Hãy cùng nói về công cụ nhé!',
  },
  {
    id: 'npc_chef',
    name: 'Chef Mia',
    role: 'Village Baker',
    roleVi: 'Đầu bếp Mia',
    topic: 'Food, Meals & Energy',
    personality: 'Energetic baker who loves sharing healthy English recipes.',
    x: 2690,
    y: 1735,
    shirtColor: '#ef4444',
    hatColor: '#ffffff',
    hairColor: '#451a03',
    greeting: 'Fresh bread keeps your energy high! What is your favorite food?',
    greetingVi: 'Bánh mì nóng giúp giữ năng lượng cao! Món ăn yêu thích của bạn là gì?',
  },
  {
    id: 'npc_merchant',
    name: 'Tom',
    role: 'General Merchant',
    roleVi: 'Chủ tạp hóa Tom',
    topic: 'Shopping & Trading',
    personality: 'Polite village merchant who loves numbers and polite English phrases.',
    x: 2680,
    y: 2320,
    shirtColor: '#7c3aed',
    hatColor: '#c4b5fd',
    hairColor: '#1f2937',
    greeting: 'Good day! Bring your harvested crops here whenever you want to earn coins.',
    greetingVi: 'Chào bạn! Hãy mang nông sản thu hoạch tới đây bất cứ lúc nào để bán lấy tiền.',
  },
  {
    id: 'npc_animals',
    name: 'Dr. Maya',
    role: 'Animal Tutor',
    roleVi: 'Giáo viên Động vật Dr. Maya',
    topic: 'Animals & Wildlife',
    topicId: 'animals',
    personality: 'Curious zoologist who asks fun questions about forest and farm animals.',
    x: 2070,
    y: 765,
    shirtColor: '#d97706',
    hatColor: '#fef3c7',
    hairColor: '#292524',
    greeting: 'Welcome to the House of Animals! Tell me about your favorite animal in English.',
    greetingVi: 'Chào mừng đến Ngôi nhà Động vật! Hãy kể tôi nghe về con vật bạn thích bằng tiếng Anh.',
  },
  {
    id: 'npc_food',
    name: 'Chef Oliver',
    role: 'Culinary Tutor',
    roleVi: 'Giáo viên Ẩm thực Oliver',
    topic: 'Food & Cooking',
    topicId: 'food',
    personality: 'Playful chef teaching ingredients, tastes, and healthy eating.',
    x: 2670,
    y: 765,
    shirtColor: '#e11d48',
    hatColor: '#ffffff',
    hairColor: '#78350f',
    greeting: 'Hello! Inside the House of Food, we cook with fresh garden crops!',
    greetingVi: 'Xin chào! Trong Ngôi nhà Đồ ăn, chúng ta nấu nướng từ nông sản tươi!',
  },
  {
    id: 'npc_colors',
    name: 'Artist Clara',
    role: 'Color Tutor',
    roleVi: 'Họa sĩ Clara',
    topic: 'Colors & Descriptions',
    topicId: 'colors',
    personality: 'Creative painter teaching vivid adjectives and shades.',
    x: 3930,
    y: 765,
    shirtColor: '#db2777',
    hatColor: '#fbcfe8',
    hairColor: '#4c1d95',
    greeting: 'Look at the emerald river and golden sun! What colors do you see today?',
    greetingVi: 'Hãy nhìn dòng sông xanh ngọc và nắng vàng! Hôm nay bạn thấy những màu sắc nào?',
  },
  {
    id: 'npc_family',
    name: 'Grandma Rose',
    role: 'Family Tutor',
    roleVi: 'Bà Rose',
    topic: 'Family & Home Life',
    topicId: 'family',
    personality: 'Kind-hearted storyteller teaching family words and warm conversations.',
    x: 4430,
    y: 765,
    shirtColor: '#ea580c',
    hatColor: '#fed7aa',
    hairColor: '#e5e7eb',
    greeting: 'Come in, dear! Who lives in your family and what do you enjoy doing together?',
    greetingVi: 'Vào đây nào cháu! Gia đình cháu có những ai và mọi người thích làm gì cùng nhau?',
  },
  {
    id: 'npc_school',
    name: 'Professor Arthur',
    role: 'School Tutor',
    roleVi: 'Giáo sư Arthur',
    topic: 'School & Study Habits',
    topicId: 'school',
    personality: 'Encouraging teacher helping learners practice study vocabulary.',
    x: 3955,
    y: 1470,
    shirtColor: '#2563eb',
    hatColor: '#1e3a8a',
    hairColor: '#6b7280',
    greeting: 'Every new word is a seed of knowledge! Ready to practice school English?',
    greetingVi: 'Mỗi từ mới là một hạt mầm tri thức! Sẵn sàng luyện tiếng Anh trường học chưa?',
  },
  {
    id: 'npc_jobs',
    name: 'Mayor Liam',
    role: 'Careers Tutor',
    roleVi: 'Thị trưởng Liam',
    topic: 'Jobs & Community Roles',
    topicId: 'jobs',
    personality: 'Friendly mayor introducing village professions and polite interviews.',
    x: 4455,
    y: 1470,
    shirtColor: '#0d9488',
    hatColor: '#115e59',
    hairColor: '#374151',
    greeting: 'Our village thrives with farmers, bakers, and scholars! What job inspires you?',
    greetingVi: 'Ngôi làng phát triển nhờ nông dân, thợ làm bánh và học giả! Nghề nào truyền cảm hứng cho bạn?',
  },
  {
    id: 'npc_nature',
    name: 'Ranger Leo',
    role: 'Nature Tutor',
    roleVi: 'Kiểm lâm Leo',
    topic: 'Nature, Forests & Weather',
    topicId: 'nature',
    personality: 'Outdoorsy ranger passionate about trees, rivers, and weather.',
    x: 3955,
    y: 2220,
    shirtColor: '#15803d',
    hatColor: '#713f12',
    hairColor: '#27272a',
    greeting: 'Listen to the birds and wind! How is the weather in your garden today?',
    greetingVi: 'Hãy lắng nghe tiếng chim và gió! Thời tiết ở khu vườn hôm nay thế nào?',
  },
  {
    id: 'npc_transport',
    name: 'Captain Nora',
    role: 'Transport Tutor',
    roleVi: 'Thuyền trưởng Nora',
    topic: 'Transportation & Directions',
    topicId: 'transportation',
    personality: 'Adventurous navigator teaching travel verbs and directions.',
    x: 2080,
    y: 3170,
    shirtColor: '#0284c7',
    hatColor: '#e0f2fe',
    hairColor: '#7c2d12',
    greeting: 'Ahoy! Do you prefer walking across bridges or riding a bicycle?',
    greetingVi: 'Chào bạn! Bạn thích đi bộ qua cầu hay đạp xe dạo quanh làng?',
  },
  {
    id: 'npc_shopping',
    name: 'Merchant Emma',
    role: 'Shopping Tutor',
    roleVi: 'Thương gia Emma',
    topic: 'Shopping & Market English',
    topicId: 'shopping',
    personality: 'Savvy shop mentor teaching bargaining, prices, and polite buying.',
    x: 2675,
    y: 3170,
    shirtColor: '#9333ea',
    hatColor: '#f3e8ff',
    hairColor: '#3f2e21',
    greeting: 'Practice asking "How much does this cost?" in English with me!',
    greetingVi: 'Hãy luyện hỏi giá "How much does this cost?" bằng tiếng Anh cùng tôi nhé!',
  },
  {
    id: 'npc_grammar',
    name: 'Scholar Sophia',
    role: 'Grammar Tutor',
    roleVi: 'Học giả Sophia',
    topic: 'English Grammar & Tenses',
    topicId: 'grammar',
    personality: 'Gentle linguist who explains tenses clearly and fixes mistakes kindly.',
    x: 4340,
    y: 3595,
    shirtColor: '#4f46e5',
    hatColor: '#e0e7ff',
    hairColor: '#1e1b4b',
    greeting: 'Welcome to the House of Grammar! Write any sentence and we will polish it together.',
    greetingVi: 'Chào mừng đến Ngôi nhà Ngữ pháp! Hãy viết bất kỳ câu nào để chúng ta cùng trau chuốt nhé.',
  },
];

// Deterministic pseudo-random generator so world trees & rocks match consistently
function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function overlapsAnyBlockedZone(x: number, y: number, margin = 65): boolean {
  if (x < 90 || x > WORLD_WIDTH - 90 || y < 90 || y > WORLD_HEIGHT - 90) return true;
  // Garden bounds
  if (
    x > GARDEN_BOUNDS.x - margin &&
    x < GARDEN_BOUNDS.x + GARDEN_BOUNDS.w + margin &&
    y > GARDEN_BOUNDS.y - margin &&
    y < GARDEN_BOUNDS.y + GARDEN_BOUNDS.h + margin
  ) {
    return true;
  }
  for (const r of ROADS) {
    if (x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin) return true;
  }
  for (const w of WATER_BODIES) {
    if (x > w.x - margin && x < w.x + w.w + margin && y > w.y - margin && y < w.y + w.h + margin) return true;
  }
  for (const b of BUILDINGS) {
    if (x > b.x - margin - 20 && x < b.x + b.w + margin + 20 && y > b.y - margin - 20 && y < b.y + b.h + margin + 40) {
      return true;
    }
  }
  return false;
}

export function generateWorldTrees(): WorldTree[] {
  const rand = seededRand(42077);
  const trees: WorldTree[] = [];
  const kinds: WorldTree['kind'][] = ['oak', 'pine', 'oak', 'apple', 'orange', 'banana', 'pine'];
  let attempts = 0;
  let idNum = 1;

  while (trees.length < 155 && attempts < 2500) {
    attempts++;
    const x = Math.round(110 + rand() * (WORLD_WIDTH - 220));
    const y = Math.round(110 + rand() * (WORLD_HEIGHT - 220));
    if (overlapsAnyBlockedZone(x, y, 70)) continue;

    // Avoid clustering too tightly
    let tooClose = false;
    for (const t of trees) {
      if (Math.hypot(t.x - x, t.y - y) < 115) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    // Pick species biased by region
    let kind = kinds[Math.floor(rand() * kinds.length)];
    if (y < 1200 && x < 1600) kind = rand() > 0.35 ? 'pine' : 'oak';
    else if (y > 2600 && x < 1600) kind = rand() > 0.35 ? 'apple' : rand() > 0.5 ? 'orange' : 'banana';

    const maxHp = kind === 'pine' ? 80 : 60;
    trees.push({
      id: `tree_${idNum++}`,
      kind,
      x,
      y,
      hp: maxHp,
      maxHp,
      regrowTimer: 0,
      shakeTimer: 0,
    });
  }
  return trees;
}

export function generateWorldResources(): WorldResourceNode[] {
  const rand = seededRand(88123);
  const nodes: WorldResourceNode[] = [];
  let attempts = 0;
  let idNum = 1;
  while (nodes.length < 75 && attempts < 1800) {
    attempts++;
    const x = Math.round(130 + rand() * (WORLD_WIDTH - 260));
    const y = Math.round(130 + rand() * (WORLD_HEIGHT - 260));
    if (overlapsAnyBlockedZone(x, y, 55)) continue;

    let tooClose = false;
    for (const n of nodes) {
      if (Math.hypot(n.x - x, n.y - y) < 140) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const kind = rand() > 0.48 ? 'stone' : 'branch';
    const maxHp = kind === 'stone' ? 50 : 20;
    nodes.push({
      id: `res_${idNum++}`,
      kind,
      x,
      y,
      hp: maxHp,
      maxHp,
      regrowTimer: 0,
    });
  }
  return nodes;
}

export const EXPLORATION_ZONES = [
  { id: 'zone_homestead', name: 'Private Garden Homestead', nameVi: 'Khu vườn Riêng', x: 1050, y: 1850, radius: 420 },
  { id: 'zone_plaza', name: 'Village Market Plaza', nameVi: 'Quảng trường Chợ làng', x: 2400, y: 1850, radius: 520 },
  { id: 'zone_nw_forest', name: 'Whispering Pine Woods', nameVi: 'Rừng Thông Thì Thầm', x: 750, y: 650, radius: 500 },
  { id: 'zone_orchard', name: 'Sunlit Fruit Orchard', nameVi: 'Vườn Quả Nắng Mai', x: 850, y: 3100, radius: 500 },
  { id: 'zone_lake', name: 'Crystal Blue Lake', nameVi: 'Hồ Nước Xanh Trong', x: 4000, y: 2750, radius: 550 },
  { id: 'zone_windmill', name: 'Ancient Windmill Hill', nameVi: 'Đồi Cối Xay Gió', x: 1645, y: 900, radius: 260 },
  { id: 'zone_observatory', name: 'Botanical Observatory', nameVi: 'Đài Quan Sát Thực Vật', x: 4785, y: 1900, radius: 280 },
];
