// ARAM popular builds per champion
// Items are Data Dragon item IDs for the current patch
// Grouped by archetype, with champion-specific overrides

// Common build templates (item IDs)
const BUILDS = {
    // AP Burst Mage: Luden's, Shadowflame, Rabadon's, Void Staff, Zhonya's, Banshee's
    AP_BURST: ['6655', '4645', '3089', '3135', '3157', '3102'],
    // AP Poke: Luden's, Horizon Focus, Rabadon's, Void Staff, Shadowflame, Zhonya's
    AP_POKE: ['6655', '4628', '3089', '3135', '4645', '3157'],
    // AP DPS/Battle Mage: Liandry's, Rylai's, Zhonya's, Rabadon's, Void Staff, Blackfire Torch
    AP_DPS: ['6653', '3116', '3157', '3089', '3135', '2503'],
    // AP Battlemage: Rod of Ages, Archangel's (upgrades to Seraph's), Rabadon's, Zhonya's, Void Staff, Banshee's
    AP_BATTLE: ['6657', '3003', '3089', '3157', '3135', '3102'],
    // ADC Crit: Kraken Slayer, Collector, IE, LDR, Phantom Dancer, Bloodthirster
    ADC_CRIT: ['6672', '6676', '3031', '3036', '3046', '3072'],
    // ADC On-hit: BotRK, Guinsoo's, Wit's End, Terminus, Runaan's, LDR
    ADC_ONHIT: ['3153', '3124', '3091', '3302', '3085', '3036'],
    // Lethality: Youmuu's, Edge of Night, Axiom Arc, Serylda's, Hubris, Maw of Malmortius
    LETHALITY: ['3142', '3814', '6696', '6694', '126697', '3156'],
    // AD Bruiser: Trinity, Sterak's, Titanic Hydra, Dead Man's, Spirit Visage, Death's Dance
    AD_BRUISER: ['3078', '3053', '3748', '3742', '3065', '6333'],
    // Tank Engage: Sunfire, Thornmail, Spirit Visage, Warmog's, Force of Nature, Dead Man's
    TANK: ['3068', '3075', '3065', '3083', '4401', '3742'],
    // AP Tank: Sunfire, Jak'Sho, Thornmail, Spirit Visage, Warmog's, Hollow Radiance
    AP_TANK: ['3068', '6665', '3075', '3065', '3083', '6664'],
    // Enchanter Support: Moonstone, Staff of Flowing Water, Ardent, Redemption, Mikael's, Zhonya's
    ENCHANTER: ['6617', '6616', '3504', '3107', '3222', '3157'],
    // AP Assassin: Hextech Rocketbelt, Shadowflame, Rabadon's, Lich Bane, Zhonya's, Void Staff
    AP_ASSASSIN: ['3152', '4645', '3089', '3100', '3157', '3135'],
    // AD Assassin: Profane Hydra, Youmuu's, Edge of Night, Serylda's, Axiom Arc, Maw of Malmortius
    AD_ASSASSIN: ['6698', '3142', '3814', '6694', '6696', '3156'],
    // Marksman Lethality: Youmuu's, Hubris, Edge of Night, Umbral Glaive, Serylda's, LDR
    ADC_LETHALITY: ['3142', '126697', '3814', '3179', '6694', '3036'],
};

// Default alternative builds per archetype (used when champion has no specific overrides)
const BUILD_ALTERNATIVES = {
    AP_BURST:       ['AP_POKE', 'AP_DPS'],
    AP_POKE:        ['AP_BURST', 'AP_DPS'],
    AP_DPS:         ['AP_BATTLE', 'AP_BURST'],
    AP_BATTLE:      ['AP_DPS', 'AP_BURST'],
    AP_ASSASSIN:    ['AP_BURST', 'AP_DPS'],
    ADC_CRIT:       ['ADC_ONHIT', 'ADC_LETHALITY'],
    ADC_ONHIT:      ['ADC_CRIT', 'AD_BRUISER'],
    ADC_LETHALITY:  ['ADC_CRIT', 'LETHALITY'],
    LETHALITY:      ['AD_ASSASSIN', 'AD_BRUISER'],
    AD_BRUISER:     ['TANK', 'LETHALITY'],
    AD_ASSASSIN:    ['LETHALITY', 'AD_BRUISER'],
    TANK:           ['AP_TANK', 'AD_BRUISER'],
    AP_TANK:        ['TANK', 'AP_DPS'],
    ENCHANTER:      ['AP_POKE', 'AP_BURST'],
};

// Champion-specific alternative builds (overrides BUILD_ALTERNATIVES)
const CHAMPION_ALT_BUILDS = {
    // AP/AD flex champions
    Ezreal:      ['AP_BURST', 'ADC_LETHALITY'],
    Kaisa:       ['AP_BURST', 'ADC_ONHIT'],
    Twitch:      ['AP_BURST', 'ADC_ONHIT'],
    KogMaw:      ['AP_BURST', 'ADC_CRIT'],
    Varus:       ['ADC_CRIT', 'AP_DPS'],
    MissFortune: ['ADC_CRIT', 'AP_BURST'],
    Shaco:       ['AD_ASSASSIN', 'AP_DPS'],
    Shyvana:     ['AD_BRUISER', 'AP_DPS'],
    Corki:       ['ADC_CRIT', 'AP_POKE'],
    Teemo:       ['AP_BURST', 'ADC_ONHIT'],
    Kayle:       ['ADC_ONHIT', 'ADC_CRIT'],
    // Tanks with AP burst options
    Malphite:    ['AP_BURST', 'TANK'],
    Gragas:      ['AP_BURST', 'TANK'],
    Volibear:    ['AD_BRUISER', 'TANK'],
    Singed:      ['AP_DPS', 'TANK'],
    Nasus:       ['AP_BURST', 'TANK'],
    Chogath:     ['AP_BURST', 'TANK'],
    Nunu:        ['AP_BURST', 'TANK'],
    Blitzcrank:  ['AP_BURST', 'TANK'],
    Amumu:       ['AP_BURST', 'TANK'],
    Maokai:      ['AP_BURST', 'TANK'],
    Nautilus:    ['AP_BURST', 'TANK'],
    Zac:         ['AP_BURST', 'TANK'],
    Galio:       ['AP_BURST', 'TANK'],
    // Fighters with on-hit/carry options
    Irelia:      ['ADC_CRIT', 'AD_BRUISER'],
    Jax:         ['ADC_ONHIT', 'TANK'],
    Yasuo:       ['ADC_ONHIT', 'AD_BRUISER'],
    Yone:        ['ADC_ONHIT', 'AD_BRUISER'],
    Tryndamere:  ['ADC_ONHIT', 'AD_BRUISER'],
    Gangplank:   ['LETHALITY', 'AD_BRUISER'],
    Gwen:        ['AP_ASSASSIN', 'AP_DPS'],
    // Supports with AP carry options
    Sona:        ['AP_POKE', 'AP_BURST'],
    Lulu:        ['AP_BURST', 'AP_POKE'],
    Karma:       ['AP_BURST', 'ENCHANTER'],
    Seraphine:   ['ENCHANTER', 'AP_BURST'],
    Morgana:     ['AP_BURST', 'ENCHANTER'],
    Soraka:      ['AP_POKE', 'AP_BURST'],
    Nami:        ['AP_BURST', 'AP_POKE'],
    Janna:       ['AP_POKE', 'AP_BURST'],
    // Assassins with bruiser/crit options
    Rengar:      ['ADC_CRIT', 'AD_BRUISER'],
    Khazix:      ['ADC_CRIT', 'AD_BRUISER'],
    // Others
    Nidalee:     ['AP_BURST', 'AP_ASSASSIN'],
    Kennen:      ['AP_DPS', 'AD_BRUISER'],
    Senna:       ['ADC_LETHALITY', 'ENCHANTER'],
    Vladimir:    ['AP_BURST', 'AP_DPS'],
    Sylas:       ['AP_BURST', 'AP_ASSASSIN'],
};

// Nice display names for build archetypes
const BUILD_NAMES = {
    AP_BURST: 'AP Burst', AP_POKE: 'AP Poke', AP_DPS: 'AP DPS',
    AP_BATTLE: 'AP Battle', AP_ASSASSIN: 'AP Assassin',
    ADC_CRIT: 'ADC Crit', ADC_ONHIT: 'ADC On-Hit', ADC_LETHALITY: 'ADC Lethality',
    LETHALITY: 'Lethality', AD_BRUISER: 'AD Bruiser', AD_ASSASSIN: 'AD Assassin',
    TANK: 'Tank', AP_TANK: 'AP Tank', ENCHANTER: 'Enchanter',
};

// Champion ID -> build template or custom item array
const CHAMPION_BUILDS = {
    // A
    Aatrox: 'AD_BRUISER',
    Ahri: 'AP_BURST',
    Akali: 'AP_ASSASSIN',
    Akshan: 'ADC_CRIT',
    Alistar: 'TANK',
    Ambessa: 'AD_BRUISER',
    Amumu: 'AP_TANK',
    Anivia: 'AP_POKE',
    Annie: 'AP_BURST',
    Aphelios: 'ADC_CRIT',
    Ashe: 'ADC_CRIT',
    AurelionSol: 'AP_DPS',
    Aurora: 'AP_BURST',
    Azir: 'AP_DPS',
    // B
    Bard: 'ENCHANTER',
    Belveth: 'ADC_ONHIT',
    Blitzcrank: 'AP_TANK',
    Brand: 'AP_DPS',
    Braum: 'TANK',
    Briar: 'AD_BRUISER',
    // C
    Caitlyn: 'ADC_CRIT',
    Camille: 'AD_BRUISER',
    Cassiopeia: 'AP_BATTLE',
    Chogath: 'AP_TANK',
    Corki: 'AP_BURST',
    // D
    Darius: 'AD_BRUISER',
    Diana: 'AP_ASSASSIN',
    Draven: 'ADC_CRIT',
    DrMundo: 'TANK',
    // E
    Ekko: 'AP_ASSASSIN',
    Elise: 'AP_BURST',
    Evelynn: 'AP_ASSASSIN',
    Ezreal: 'ADC_CRIT',
    // F
    Fiddlesticks: 'AP_DPS',
    Fiora: 'AD_BRUISER',
    Fizz: 'AP_ASSASSIN',
    // G
    Galio: 'AP_TANK',
    Gangplank: 'ADC_CRIT',
    Garen: 'AD_BRUISER',
    Gnar: 'AD_BRUISER',
    Gragas: 'AP_TANK',
    Graves: 'LETHALITY',
    Gwen: 'AP_BATTLE',
    // H
    Hecarim: 'AD_BRUISER',
    Heimerdinger: 'AP_POKE',
    Hwei: 'AP_POKE',
    // I
    Illaoi: 'AD_BRUISER',
    Irelia: 'ADC_ONHIT',
    Ivern: 'ENCHANTER',
    // J
    Janna: 'ENCHANTER',
    JarvanIV: 'AD_BRUISER',
    Jax: 'AD_BRUISER',
    Jayce: 'LETHALITY',
    Jhin: 'ADC_CRIT',
    Jinx: 'ADC_CRIT',
    // K
    Kaisa: 'ADC_CRIT',
    Kalista: 'ADC_CRIT',
    Karma: 'AP_POKE',
    Karthus: 'AP_DPS',
    Kassadin: 'AP_BATTLE',
    Katarina: 'AP_ASSASSIN',
    Kayle: 'AP_DPS',
    Kayn: 'AD_ASSASSIN',
    Kennen: 'AP_BURST',
    Khazix: 'AD_ASSASSIN',
    Kindred: 'ADC_CRIT',
    Kled: 'AD_BRUISER',
    KogMaw: 'ADC_ONHIT',
    KSante: 'TANK',
    // L
    Leblanc: 'AP_BURST',
    LeeSin: 'AD_BRUISER',
    Leona: 'TANK',
    Lillia: 'AP_DPS',
    Lissandra: 'AP_BURST',
    Locke: 'AD_ASSASSIN',
    Lucian: 'ADC_CRIT',
    Lulu: 'ENCHANTER',
    Lux: 'AP_POKE',
    // M
    Malphite: 'AP_TANK',
    Malzahar: 'AP_DPS',
    Maokai: 'AP_TANK',
    MasterYi: 'ADC_ONHIT',
    Mel: 'AP_BURST',
    Milio: 'ENCHANTER',
    MissFortune: 'ADC_LETHALITY',
    Mordekaiser: 'AP_DPS',
    Morgana: 'AP_DPS',
    // N
    Naafiri: 'AD_ASSASSIN',
    Nami: 'ENCHANTER',
    Nasus: 'AD_BRUISER',
    Nautilus: 'AP_TANK',
    Neeko: 'AP_BURST',
    Nidalee: 'AP_POKE',
    Nilah: 'ADC_CRIT',
    Nocturne: 'AD_ASSASSIN',
    Nunu: 'AP_TANK',
    // O
    Olaf: 'AD_BRUISER',
    Orianna: 'AP_BURST',
    Ornn: 'TANK',
    // P
    Pantheon: 'LETHALITY',
    Poppy: 'TANK',
    Pyke: 'AD_ASSASSIN',
    // Q
    Qiyana: 'AD_ASSASSIN',
    Quinn: 'LETHALITY',
    // R
    Rakan: 'ENCHANTER',
    Rammus: 'TANK',
    RekSai: 'AD_BRUISER',
    Rell: 'TANK',
    Renata: 'ENCHANTER',
    Renekton: 'AD_BRUISER',
    Rengar: 'AD_ASSASSIN',
    Riven: 'AD_BRUISER',
    Rumble: 'AP_DPS',
    Ryze: 'AP_BATTLE',
    // S
    Samira: 'ADC_CRIT',
    Sejuani: 'TANK',
    Senna: 'ADC_CRIT',
    Seraphine: 'AP_POKE',
    Sett: 'AD_BRUISER',
    Shaco: 'AP_BURST',
    Shen: 'TANK',
    Shyvana: 'AP_BURST',
    Singed: 'AP_TANK',
    Sion: 'TANK',
    Sivir: 'ADC_CRIT',
    Skarner: 'TANK',
    Smolder: 'ADC_CRIT',
    Sona: 'ENCHANTER',
    Soraka: 'ENCHANTER',
    Swain: 'AP_DPS',
    Sylas: 'AP_BATTLE',
    Syndra: 'AP_BURST',
    // T
    TahmKench: 'TANK',
    Taliyah: 'AP_BURST',
    Talon: 'AD_ASSASSIN',
    Taric: 'TANK',
    Teemo: 'AP_DPS',
    Thresh: 'TANK',
    Tristana: 'ADC_CRIT',
    Trundle: 'AD_BRUISER',
    Tryndamere: 'ADC_CRIT',
    TwistedFate: 'AP_BURST',
    Twitch: 'ADC_CRIT',
    // U
    Udyr: 'AD_BRUISER',
    Urgot: 'AD_BRUISER',
    // V
    Varus: 'ADC_LETHALITY',
    Vayne: 'ADC_ONHIT',
    Veigar: 'AP_BURST',
    Velkoz: 'AP_POKE',
    Vex: 'AP_BURST',
    Vi: 'AD_BRUISER',
    Viego: 'AD_BRUISER',
    Viktor: 'AP_BURST',
    Vladimir: 'AP_BATTLE',
    Volibear: 'AP_TANK',
    // W
    Warwick: 'AD_BRUISER',
    MonkeyKing: 'AD_BRUISER',
    // X
    Xayah: 'ADC_CRIT',
    Xerath: 'AP_POKE',
    XinZhao: 'AD_BRUISER',
    // Y
    Yasuo: 'ADC_CRIT',
    Yone: 'ADC_CRIT',
    Yorick: 'AD_BRUISER',
    Yunara: 'ADC_CRIT',
    Yuumi: 'ENCHANTER',
    // Z
    Zaahen: 'AD_BRUISER',
    Zac: 'AP_TANK',
    Zed: 'AD_ASSASSIN',
    Zeri: 'ADC_CRIT',
    Ziggs: 'AP_POKE',
    Zilean: 'AP_POKE',
    Zoe: 'AP_BURST',
    Zyra: 'AP_DPS',
};

// Skill order per champion: [first3levels, maxOrder]
// first3 = what to take at levels 1/2/3, max = priority after that
const CHAMPION_SKILLS = {
    Aatrox:     ['Q E W', 'Q > E > W'],
    Ahri:       ['Q W E', 'Q > W > E'],
    Akali:      ['Q E W', 'Q > E > W'],
    Akshan:     ['Q E W', 'Q > E > W'],
    Alistar:    ['Q W E', 'W > Q > E'],
    Amumu:      ['E Q W', 'E > Q > W'],
    Anivia:     ['Q E W', 'Q > E > W'],
    Annie:      ['Q W E', 'Q > W > E'],
    Aphelios:   ['Q W E', 'Q > W > E'],
    Ashe:       ['W Q E', 'W > Q > E'],
    AurelionSol:['Q W E', 'Q > W > E'],
    Aurora:     ['Q E W', 'Q > E > W'],
    Azir:       ['W Q E', 'W > Q > E'],
    Bard:       ['Q W E', 'Q > W > E'],
    Belveth:    ['E Q W', 'E > Q > W'],
    Blitzcrank: ['Q E W', 'Q > W > E'],
    Brand:      ['W E Q', 'W > E > Q'],
    Braum:      ['Q E W', 'Q > E > W'],
    Briar:      ['Q W E', 'Q > W > E'],
    Caitlyn:    ['Q W E', 'Q > W > E'],
    Camille:    ['Q E W', 'Q > E > W'],
    Cassiopeia: ['E Q W', 'E > Q > W'],
    Chogath:    ['Q W E', 'Q > W > E'],
    Corki:      ['Q E W', 'Q > E > W'],
    Darius:     ['Q W E', 'Q > E > W'],
    Diana:      ['Q W E', 'Q > W > E'],
    Draven:     ['Q W E', 'Q > W > E'],
    DrMundo:    ['Q E W', 'Q > E > W'],
    Ekko:       ['Q E W', 'Q > E > W'],
    Elise:      ['Q W E', 'Q > W > E'],
    Evelynn:    ['Q E W', 'Q > E > W'],
    Ezreal:     ['Q E W', 'Q > E > W'],
    Fiddlesticks:['W E Q', 'W > E > Q'],
    Fiora:      ['Q E W', 'Q > E > W'],
    Fizz:       ['E Q W', 'E > Q > W'],
    Galio:      ['Q W E', 'Q > W > E'],
    Gangplank:  ['Q E W', 'Q > E > W'],
    Garen:      ['Q E W', 'E > Q > W'],
    Gnar:       ['Q W E', 'Q > W > E'],
    Gragas:     ['Q E W', 'Q > E > W'],
    Graves:     ['Q E W', 'Q > E > W'],
    Gwen:       ['Q E W', 'Q > E > W'],
    Hecarim:    ['Q W E', 'Q > E > W'],
    Heimerdinger:['Q W E', 'Q > W > E'],
    Hwei:       ['Q W E', 'Q > W > E'],
    Illaoi:     ['Q E W', 'Q > E > W'],
    Irelia:     ['Q E W', 'Q > E > W'],
    Ivern:      ['E Q W', 'E > Q > W'],
    Janna:      ['W E Q', 'W > E > Q'],
    JarvanIV:   ['Q E W', 'Q > E > W'],
    Jax:        ['Q W E', 'W > Q > E'],
    Jayce:      ['Q E W', 'Q > E > W'],
    Jhin:       ['Q W E', 'Q > W > E'],
    Jinx:       ['Q W E', 'Q > W > E'],
    Kaisa:      ['Q E W', 'Q > E > W'],
    Kalista:    ['Q E W', 'Q > E > W'],
    Karma:      ['Q E W', 'Q > E > W'],
    Karthus:    ['Q E W', 'Q > E > W'],
    Kassadin:   ['Q E W', 'Q > E > W'],
    Katarina:   ['Q E W', 'Q > E > W'],
    Kayle:      ['E Q W', 'E > Q > W'],
    Kayn:       ['Q W E', 'Q > W > E'],
    Kennen:     ['Q W E', 'Q > W > E'],
    Khazix:     ['Q W E', 'Q > W > E'],
    Kindred:    ['Q W E', 'Q > W > E'],
    Kled:       ['Q W E', 'Q > W > E'],
    KogMaw:     ['W Q E', 'W > Q > E'],
    KSante:     ['Q W E', 'Q > W > E'],
    Leblanc:    ['Q W E', 'Q > W > E'],
    LeeSin:     ['Q W E', 'Q > W > E'],
    Leona:      ['E Q W', 'E > Q > W'],
    Lillia:     ['Q W E', 'Q > W > E'],
    Lissandra:  ['Q W E', 'Q > W > E'],
    Lucian:     ['Q E W', 'Q > E > W'],
    Lulu:       ['Q E W', 'Q > E > W'],
    Lux:        ['E Q W', 'E > Q > W'],
    Malphite:   ['Q E W', 'Q > E > W'],
    Malzahar:   ['E Q W', 'E > Q > W'],
    Maokai:     ['E Q W', 'E > Q > W'],
    MasterYi:   ['Q E W', 'Q > E > W'],
    Mel:        ['Q W E', 'Q > W > E'],
    Milio:      ['Q W E', 'Q > W > E'],
    MissFortune:['Q E W', 'Q > E > W'],
    Mordekaiser:['Q E W', 'Q > E > W'],
    Morgana:    ['W Q E', 'W > Q > E'],
    Naafiri:    ['Q W E', 'Q > W > E'],
    Nami:       ['W E Q', 'W > E > Q'],
    Nasus:      ['Q E W', 'Q > E > W'],
    Nautilus:   ['Q E W', 'E > Q > W'],
    Neeko:      ['Q E W', 'Q > E > W'],
    Nidalee:    ['Q E W', 'Q > E > W'],
    Nilah:      ['Q E W', 'Q > E > W'],
    Nocturne:   ['Q E W', 'Q > E > W'],
    Nunu:       ['Q E W', 'Q > E > W'],
    Olaf:       ['Q E W', 'Q > E > W'],
    Orianna:    ['Q W E', 'Q > W > E'],
    Ornn:       ['Q W E', 'Q > W > E'],
    Pantheon:   ['Q E W', 'Q > E > W'],
    Poppy:      ['Q E W', 'Q > E > W'],
    Pyke:       ['Q E W', 'Q > E > W'],
    Qiyana:     ['Q W E', 'Q > W > E'],
    Quinn:      ['Q E W', 'Q > E > W'],
    Rakan:      ['W Q E', 'W > Q > E'],
    Rammus:     ['W E Q', 'W > E > Q'],
    RekSai:     ['Q E W', 'Q > E > W'],
    Rell:       ['Q W E', 'Q > W > E'],
    Renata:     ['Q E W', 'Q > E > W'],
    Renekton:   ['Q E W', 'Q > E > W'],
    Rengar:     ['Q W E', 'Q > W > E'],
    Riven:      ['Q E W', 'Q > E > W'],
    Rumble:     ['Q E W', 'Q > E > W'],
    Ryze:       ['Q E W', 'Q > E > W'],
    Samira:     ['Q E W', 'Q > E > W'],
    Sejuani:    ['E Q W', 'E > Q > W'],
    Senna:      ['Q W E', 'Q > W > E'],
    Seraphine:  ['Q E W', 'Q > E > W'],
    Sett:       ['Q W E', 'Q > W > E'],
    Shaco:      ['E W Q', 'E > W > Q'],
    Shen:       ['Q E W', 'Q > E > W'],
    Shyvana:    ['E Q W', 'E > Q > W'],
    Singed:     ['Q E W', 'Q > E > W'],
    Sion:       ['Q E W', 'Q > E > W'],
    Sivir:      ['Q W E', 'Q > W > E'],
    Skarner:    ['Q E W', 'Q > E > W'],
    Smolder:    ['Q W E', 'Q > W > E'],
    Sona:       ['Q W E', 'Q > W > E'],
    Soraka:     ['Q W E', 'W > Q > E'],
    Swain:      ['Q E W', 'Q > E > W'],
    Sylas:      ['Q E W', 'Q > E > W'],
    Syndra:     ['Q W E', 'Q > W > E'],
    TahmKench:  ['Q E W', 'Q > E > W'],
    Taliyah:    ['Q E W', 'Q > E > W'],
    Talon:      ['W Q E', 'W > Q > E'],
    Taric:      ['Q E W', 'Q > E > W'],
    Teemo:      ['Q E W', 'E > Q > W'],
    Thresh:     ['Q E W', 'E > Q > W'],
    Tristana:   ['E Q W', 'E > Q > W'],
    Trundle:    ['Q E W', 'Q > E > W'],
    Tryndamere: ['Q E W', 'Q > E > W'],
    TwistedFate:['W Q E', 'W > Q > E'],
    Twitch:     ['E Q W', 'E > Q > W'],
    Udyr:       ['Q W E', 'Q > W > E'],
    Urgot:      ['Q E W', 'Q > E > W'],
    Varus:      ['Q E W', 'Q > E > W'],
    Vayne:      ['Q W E', 'Q > W > E'],
    Veigar:     ['Q W E', 'Q > W > E'],
    Velkoz:     ['Q W E', 'Q > W > E'],
    Vex:        ['Q W E', 'Q > W > E'],
    Vi:         ['Q E W', 'Q > E > W'],
    Viego:      ['Q W E', 'Q > W > E'],
    Viktor:     ['Q E W', 'Q > E > W'],
    Vladimir:   ['Q E W', 'Q > E > W'],
    Volibear:   ['Q W E', 'Q > W > E'],
    Warwick:    ['Q E W', 'Q > E > W'],
    MonkeyKing: ['Q E W', 'Q > E > W'],
    Xayah:      ['Q W E', 'Q > W > E'],
    Xerath:     ['Q W E', 'Q > W > E'],
    XinZhao:    ['Q W E', 'Q > W > E'],
    Yasuo:      ['Q E W', 'Q > E > W'],
    Yone:       ['Q E W', 'Q > E > W'],
    Yorick:     ['Q E W', 'Q > E > W'],
    Yuumi:      ['Q E W', 'Q > E > W'],
    Zac:        ['Q E W', 'E > Q > W'],
    Zed:        ['Q W E', 'Q > W > E'],
    Zeri:       ['Q E W', 'Q > E > W'],
    Ziggs:      ['Q E W', 'Q > E > W'],
    Zilean:     ['Q W E', 'Q > W > E'],
    Zoe:        ['Q E W', 'Q > E > W'],
    Zyra:       ['Q W E', 'Q > W > E'],
};

// Champion-specific combat rotations (skill sequences for a typical trade/fight)
// For champions where the maxOrder-derived rotation would be misleading
const CHAMPION_ROTATIONS = {
    // Engage ultimates — open with R
    Malphite:    'R → E → Q → W',
    Amumu:       'Q → R → W → E',
    Zac:         'E → R → Q → W',
    Annie:       'W → R → Q → W',
    Diana:       'W → Q → R → Q',
    Galio:       'E → Q → R → W',
    JarvanIV:    'E → Q → R → W',
    Leona:       'E → Q → R → W',
    Lissandra:   'Q → W → R → Q',
    Malzahar:    'E → W → Q → R',
    Nunu:        'E → Q → R → W',
    Orianna:     'Q → W → R → Q',
    Sejuani:     'Q → R → E → W',
    Vi:          'Q → R → E → Q',
    Rammus:      'W → E → Q → R',
    // Complex combos
    Ahri:        'E → Q → W → R → Q',
    Akali:       'Q → E → R → Q → E',
    Brand:       'W → E → Q → R → W',
    Ekko:        'Q → W → E → R → Q',
    Ezreal:      'W → Q → E → R → Q',
    Fizz:        'E → Q → W → R → E',
    Katarina:    'Q → E → W → R → Q',
    Leblanc:     'W → Q → E → R → Q',
    Lux:         'E → Q → R → E → Q',
    Morgana:     'Q → W → E → R → Q',
    Riven:       'Q → Q → Q → E → R → W',
    Shaco:       'W → Q → E → R → E',
    Syndra:      'W → Q → E → R → Q',
    Veigar:      'E → W → Q → R → Q',
    Xerath:      'E → Q → W → R → Q',
    Yasuo:       'E → Q → R → Q → E',
    Yone:        'E → Q → R → Q → E',
    Zed:         'W → E → Q → R → Q',
    Ziggs:       'W → Q → E → R → Q',
    // Poke-first patterns
    Jinx:        'W → Q → E → R → Q',
    MissFortune: 'E → Q → R → Q',
    Ashe:        'W → E → R → W → Q',
    Caitlyn:     'W → E → Q → R → Q',
    // Support rotations
    Janna:       'W → Q → E → R',
    Lulu:        'W → Q → E → R',
    Nami:        'W → Q → E → R',
    Sona:        'Q → W → E → R → Q',
    Soraka:      'Q → W → E → R',
    Thresh:      'Q → W → E → R',
    Seraphine:   'E → Q → W → R → Q',
};

// Derive a basic rotation from maxOrder for champions without an explicit one
function deriveRotation(maxOrder) {
    const skills = maxOrder.split(' > ');
    if (skills.length < 2) return null;
    const [a, b] = skills;
    return `${a} → ${b} → R → ${a} → ${b}`;
}

function resolveItems(templateKey, dataDragon) {
    const itemIds = BUILDS[templateKey] || BUILDS.AP_BURST;
    return itemIds.map(id => {
        const item = dataDragon.getItem(id);
        return item ? { id, name: item.name, icon: item.icon } : { id, name: 'Unknown', icon: '' };
    });
}

function deduplicateBuilds(builds) {
    const unique = [];
    for (const build of builds) {
        const ids = build.items.map(i => i.id);
        const tooSimilar = unique.some(kept => {
            const keptSet = new Set(kept.items.map(i => i.id));
            const overlap = ids.filter(id => keptSet.has(id)).length;
            return overlap / ids.length >= 2 / 3;
        });
        if (!tooSimilar) unique.push(build);
    }
    return unique;
}

function getBuilds(championStringId, dataDragon) {
    const primary = CHAMPION_BUILDS[championStringId] || 'AP_BURST';
    const altKeys = CHAMPION_ALT_BUILDS[championStringId] || BUILD_ALTERNATIVES[primary] || ['AP_POKE', 'AP_DPS'];

    const keys = [primary, ...altKeys];
    const builds = deduplicateBuilds(keys.map(key => ({
        buildName: BUILD_NAMES[key] || key.replace(/_/g, ' '),
        items: resolveItems(key, dataDragon),
    })));

    const skills = CHAMPION_SKILLS[championStringId] || ['Q W E', 'Q > W > E'];
    const rotation = CHAMPION_ROTATIONS[championStringId] || deriveRotation(skills[1]);
    return { builds, skillOrder: { first3: skills[0], maxOrder: skills[1] }, rotation };
}

function getBuildByChampionKey(championKey, dataDragon) {
    const champ = dataDragon.getChampion(championKey);
    if (!champ) return { builds: [], skillOrder: null };
    return getBuilds(champ.id, dataDragon);
}

// Rotation for a champion given its max order: hand-written if we have one, else derived
function getRotation(championStringId, maxOrder) {
    return CHAMPION_ROTATIONS[championStringId] || deriveRotation(maxOrder);
}

module.exports = { getBuilds, getBuildByChampionKey, getRotation };
