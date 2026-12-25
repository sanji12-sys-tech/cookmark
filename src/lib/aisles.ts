// Sorts ingredients into supermarket aisles, in the order you'd usually walk
// through a Coles or Woolworths, so the list takes you through the shop once.

export const AISLES = [
  'Fruit & veg',
  'Meat & seafood',
  'Dairy, eggs & deli',
  'Bakery',
  'Rice, pasta & noodles',
  'Sauces, oils & vinegar',
  'Herbs, spices & baking',
  'Cans & jars',
  'Frozen',
  'Other'
] as const;

export type Aisle = (typeof AISLES)[number];

/** Pastel header colour for each aisle. Used only in the PDF export (print styles). */
export const AISLE_COLOURS: Record<Aisle, string> = {
  'Fruit & veg': '#DCEFD6', // green
  'Meat & seafood': '#F6D5D1', // red
  'Dairy, eggs & deli': '#FBF2D5', // vanilla
  Bakery: '#EFE1C9', // wheat
  'Rice, pasta & noodles': '#F7EDB5', // butter yellow
  'Sauces, oils & vinegar': '#FADFC8', // apricot
  'Herbs, spices & baking': '#F6DCEA', // pink
  'Cans & jars': '#D9E5F3', // blue
  Frozen: '#D4EEEF', // icy aqua
  Other: '#ECEAE4' // warm grey
};

// Checked top to bottom; the first match wins. So the more specific rules
// come first: "frozen peas" is Frozen (not veg), "egg noodles" are noodles
// (not eggs), "chicken stock" is a pantry item (not meat), "coconut milk" is
// a can (not dairy), "garlic powder" is a spice (not fresh garlic). Meat
// comes before spices so "ground beef" is meat, not a ground spice.
const RULES: [Aisle, RegExp][] = [
  ['Frozen', /\bfrozen\b|ice cream|\bdumplings?\b|\bpastry\b/],
  ['Rice, pasta & noodles', /\brice\b|noodles?|pasta|penne|spaghetti|fettuccine|linguine|macaroni|lasagne|tortelloni|ravioli|couscous|quinoa|vermicelli|bihon|canton|\boats\b/],
  ['Cans & jars', /\bcanned\b|\btinned\b|\bcans?\b|\btins?\b|coconut (milk|cream)|tomato (paste|puree|passata)|passata|crushed tomatoes|diced tomatoes|sun-dried|olives|capers|pickles?|beans in|chickpeas|lentils|(black|kidney|cannellini|pinto|borlotti|butter|baked) beans|corn kernels|tuna in|sardines|peanut butter|salsa|\bjam\b|\bhoney\b|stock\b|broth|bouillon/],
  ['Sauces, oils & vinegar', /\bsauce\b|ketchup|mayo|mayonnaise|mustard|vinegar|\boil\b|soy|kecap|fish sauce|oyster|hoisin|teriyaki|sriracha|sambal|gochujang|miso|patis|bagoong|dressing|chilli oil|sesame oil|mirin/],
  ['Meat & seafood', /chicken|beef|pork|lamb|mince|steak|sirloin|chuck|brisket|ribs?\b|wings?\b|thighs?\b|breasts?\b|drumsticks?|sausages?|bacon|ham\b|chorizo|longganisa|tocino|salmon|tuna|prawns?|shrimp|fish|squid|calamari|mussels|crab|barramundi|snapper|\bcod\b|tofu/],
  ['Herbs, spices & baking', /powder|ground|dried|flakes|seeds?\b|peppercorns?|(black|white|ground) pepper|^pepper$|salt and pepper|\bsalt\b|paprika|cumin|turmeric|cinnamon|nutmeg|oregano|thyme|bay leaf|bay leaves|star anise|sumac|seasoning|cloves$|curry|garam masala|five spice|msg|sugar|\bflour\b|cornflour|cornstarch|baking|yeast|vanilla|cocoa|chocolate|breadcrumbs|panko/],
  ['Dairy, eggs & deli', /\beggs?\b|milk|cream|butter|cheese|parmesan|mozzarella|cheddar|feta|ricotta|yoghurt|yogurt|ghee|salami|prosciutto/],
  ['Bakery', /bread|buns?\b|rolls?\b|wraps?\b|tortillas?|pita|baguette|croissant|brioche|pandesal/],
  ['Fruit & veg', /garlic|(bell|red|green|yellow) peppers?|onions?|shallots?|ginger|chill(i|ies)|capsicum|tomato|potato|carrot|broccoli|cauliflower|cabbage|bok choy|pak choy|spinach|lettuce|kale|cucumber|zucchini|eggplant|pumpkin|sweet potato|corn\b|peas\b|beans\b|snow peas|celery|mushrooms?|avocado|lemon|lime|calamansi|orange|apple|banana|mango|pineapple|berries|coriander|cilantro|parsley|basil|mint|dill|rosemary|lemongrass|spring onions?|scallions?|leek|radish|beetroot|asparagus|sprouts|herbs?\b|salad|lettuce/]
];

/** Which aisle an ingredient is in, from its name. Unknown ones go to "Other". */
export function aisleOf(name: string): Aisle {
  const n = name.toLowerCase();
  for (const [aisle, re] of RULES) if (re.test(n)) return aisle;
  return 'Other';
}
