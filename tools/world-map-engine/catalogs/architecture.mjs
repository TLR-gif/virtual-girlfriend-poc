// Architectural templates, dimensions and visual defaults.
export const GROUND_FLOORS={
 restaurant:['Dining room','Kitchen','Restroom','Storage'],cafe:['Dining room','Bar','Restroom','Storage'],bar:['Bar','Lounge','Restroom','Storage'],metal_bar:['Bar','Stage','Restroom','Storage'],nightclub:['Dance floor','Bar','Restroom','Storage'],
 hotel:['Reception','Lounge','Restroom','Storage'],cinema:['Screening room','Lobby','Restroom','Storage'],gym:['Gym floor','Changing room','Restroom','Storage'],pool:['Pool hall','Changing room','Restroom','Reception'],museum:['Exhibition','Exhibition','Restroom','Storage'],library:['Reading room','Reading room','Restroom','Storage'],sports_center:['Sports hall','Changing room','Restroom','Storage'],
 office:['Office','Meeting room','Break room','Restroom'],factory:['Production hall','Loading bay','Break room','Restroom'],clothing_shop:['Sales floor','Fitting room','Restroom','Storage'],supermarket:['Grocery floor','Checkout','Restroom','Storage'],clinic:['Consultation','Waiting room','Restroom','Storage'],salon:['Salon floor','Reception','Restroom','Storage'],workshop:['Workshop','Storage','Break room','Restroom'],school:['Classroom','Classroom','Staff room','Restroom'],shop:['Sales floor','Checkout','Restroom','Storage'],
 park:['Garden','Play area','Picnic area','Garden'],beach:['Sand','Water','Promenade','Lifeguard'],home:['Living room','Bedroom','Kitchen','Bathroom']
};
export const DEFAULT_PALETTE=['#e8d9c0','#d3ddd2','#dbdbe8','#ded0c4','#d8e3e7'];
export const SIZE_BY_TYPE={factory:[42,28],supermarket:[36,24],pool:[38,24],sports_center:[42,28],office:[28,18],nightclub:[30,20],hotel:[28,20],cinema:[32,22],park:[70,50],beach:[100,65],home:[11,9]};

// Dimensions in metres. The current floor generator expects exactly four zones.
export const DEFAULT_SIZE=[18,12];
export const OUTDOOR_TYPES=['park','beach'];
export const HOTEL_UPPER_FLOORS=[
 ['Hotel room','Hotel room','Hotel room','Hotel room'],
 ['Hotel room','Hotel room','Hotel room','Hotel room']
];
export const LARGE_HOME_UPPER_FLOORS=[['Bedroom','Study','Bathroom','Bedroom']];
export const DEFAULT_STYLES=['Contemporary','Classic','Mediterranean','Industrial'];
export const STYLE_BY_TYPE={metal_bar:'Industrial / rock'};
export const STYLE_PALETTES=[
 {pattern:/rock|metal|industrial|alternative/i,colors:['#bcb7bd','#c7b9b1','#b7c1c6']},
 {pattern:/minimal|sport/i,colors:['#e9e9e2','#d3e2e0','#e2e3e7']},
 {pattern:/bohem|art/i,colors:['#e1c4aa','#d9d4a9','#c9d6b7']},
 {pattern:/classic/i,colors:['#e5d5b9','#d9c6b5','#dfded0']}
];
export const MATERIALS=['Wood and plaster','Tile and painted walls','Concrete and wood'];
export const OUTDOOR_MATERIAL='Landscaped outdoors';
export const OUTDOOR_COLORS={Water:'#9ccfe4',Sand:'#e7d19c'};
export const OUTDOOR_DEFAULT_COLOR='#b8d5a5';
export const CIRCULATION_COLORS={outdoor:'#d9c7a6',indoor:'#f1e9db'};
