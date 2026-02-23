// Champion classification module — shared between Node.js (require) and browser (<script>)
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = factory();
    } else {
        root.ChampionClasses = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {

    // Champions whose primary tag doesn't reflect their actual damage type
    const AP_CHAMPIONS = new Set([
        'Akali','Diana','Ekko','Evelynn','Fizz','Katarina','LeBlanc','Nidalee','Elise',  // AP assassins
        'Mordekaiser','Singed','Rumble','Lillia','Gwen','Sylas',                          // AP fighters
        'Amumu','Galio','Maokai','Nunu','Zac',                                            // AP tanks
    ]);

    const MIXED_CHAMPIONS = new Set([
        'Corki','Kaisa','Shyvana','Jax','Volibear','Udyr','TwistedFate',
    ]);

    function getDamageType(champ) {
        if (!champ) return 'unknown';
        if (AP_CHAMPIONS.has(champ.id)) return 'ap';
        if (MIXED_CHAMPIONS.has(champ.id)) return 'mixed';
        const primary = champ.tags && champ.tags[0];
        if (primary === 'Mage' || primary === 'Support') return 'ap';
        if (primary === 'Marksman' || primary === 'Assassin' || primary === 'Fighter') return 'ad';
        if (primary === 'Tank') return 'mixed';
        return 'ad';
    }

    function getRole(champ) {
        if (!champ || !champ.tags) return 'Unknown';
        return champ.tags[0] || 'Unknown';
    }

    // Ranged roles vs melee roles for synergy detection
    const MELEE_ROLES = new Set(['Tank', 'Fighter', 'Assassin']);
    const RANGED_ROLES = new Set(['Mage', 'Marksman', 'Support']);

    /**
     * Analyze a team composition given an array of champion IDs.
     * @param {number[]} teamChampIds - array of numeric champion IDs
     * @param {function} getChampFn - function(id) => champion object with { id, tags }
     * @returns {{ ap, ad, mixed, roles: Object, hasTank, hasFrontline, allMelee, allRanged, count }}
     */
    function analyzeTeamComp(teamChampIds, getChampFn) {
        let ap = 0, ad = 0, mixed = 0;
        const roles = {};
        let meleeCount = 0, rangedCount = 0;
        let count = 0;

        for (const champId of teamChampIds) {
            const champ = getChampFn(champId);
            if (!champ) continue;
            count++;

            const dmg = getDamageType(champ);
            if (dmg === 'ap') ap++;
            else if (dmg === 'ad') ad++;
            else mixed++;

            const role = getRole(champ);
            roles[role] = (roles[role] || 0) + 1;

            if (MELEE_ROLES.has(role)) meleeCount++;
            else if (RANGED_ROLES.has(role)) rangedCount++;
        }

        const hasTank = (roles['Tank'] || 0) > 0;
        const hasFighter = (roles['Fighter'] || 0) > 0;
        const hasFrontline = hasTank || hasFighter;

        return {
            ap, ad, mixed, roles, count,
            hasTank, hasFighter, hasFrontline,
            allMelee: count > 0 && meleeCount === count,
            allRanged: count > 0 && rangedCount === count,
        };
    }

    return {
        AP_CHAMPIONS,
        MIXED_CHAMPIONS,
        getDamageType,
        getRole,
        analyzeTeamComp,
    };

}));
