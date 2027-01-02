lang-name-ru = Русский
lang-name-en = English
strategy-new = Starting strategy
strategy-player = Player's strategy
strategy-own = { $name }
plan-kind-free = free
plan-kind-locked = can be bought
plan-kind-blocked = unavailable
plan-rushed-construction = construction rushed for shards
plan-rushed-production = production rushed for shards
plan-construction = under construction
plan-colours = Colours on the map
plan-start-land = land open at the start
building-W_GuildRaidsEarlyMiddleAge_Residential1 = Multistorey House
building-W_GuildRaidsEarlyMiddleAge_Residential2 = Frame House
building-W_GuildRaidsEarlyMiddleAge_Residential3 = Clapboard House
building-W_GuildRaidsEarlyMiddleAge_Tannery = Tannery
building-W_GuildRaidsEarlyMiddleAge_Shoemaker = Shoemaker
building-W_GuildRaidsEarlyMiddleAge_Bakery = Bakery
building-W_GuildRaidsEarlyMiddleAge_Marketplace = Marketplace
building-W_GuildRaidsEarlyMiddleAge_Galgen = Gallows
building-W_GuildRaidsEarlyMiddleAge_Pranger = Pillory
building-W_GuildRaidsEarlyMiddleAge_Hedgewithflowers = Hedge with Flowers
building-W_GuildRaidsEarlyMiddleAge_Cypress = Cypress
building-W_GuildRaidsEarlyMiddleAge_Pond = Pond
building-W_GuildRaidsHighMiddleAge_Residential1 = Mansion
building-W_GuildRaidsHighMiddleAge_Residential2 = Brownstone House
building-W_GuildRaidsHighMiddleAge_Residential3 = Town House
building-W_GuildRaidsHighMiddleAge_Wheatfarm = Farm
building-W_GuildRaidsHighMiddleAge_Alchimist = Alchemist
building-W_GuildRaidsHighMiddleAge_Windmill = Windmill
building-W_GuildRaidsHighMiddleAge_Church = Church
building-W_GuildRaidsHighMiddleAge_Printshop = Printer
building-W_GuildRaidsHighMiddleAge_Doctor = Doctor
building-W_GuildRaidsHighMiddleAge_Gargoyle = Gargoyle
building-W_GuildRaidsHighMiddleAge_Signpost = Signpost
building-W_GuildRaidsHighMiddleAge_Flag = Flag
building-W_GuildRaidsLateMiddleAge_Residential1 = Estate House
building-W_GuildRaidsLateMiddleAge_Residential2 = Apartment House
building-W_GuildRaidsLateMiddleAge_Residential3 = Manor
building-W_GuildRaidsLateMiddleAge_Brewery = Brewery
building-W_GuildRaidsLateMiddleAge_Spicefarm = Spice Trader
building-W_GuildRaidsLateMiddleAge_Barrelproducer = Cooperage
building-W_GuildRaidsLateMiddleAge_Palace = Palace
building-W_GuildRaidsLateMiddleAge_Library = Library
building-W_GuildRaidsLateMiddleAge_Cartographer = Cartographer
building-W_GuildRaidsLateMiddleAge_Sailorstatue = Nautical Statue
building-W_GuildRaidsLateMiddleAge_Treegroup = Group of Trees
building-W_GuildRaidsLateMiddleAge_Decayedtower = Tower Ruin
building-W_GuildRaidsEarlyMiddleAge_BronzeFoundry = Copper Foundry
building-W_GuildRaidsHighMiddleAge_Brickworks = Brickworks
building-W_GuildRaidsEarlyMiddleAge_Beekeeper = Beekeeper
building-W_GuildRaidsHighMiddleAge_Ropery = Ropery
building-W_GuildRaidsLateMiddleAge_Gunpowder = Gunpowder Manufactory
building-W_GuildRaidsEarlyMiddleAge_Spearmanbarracks = Mercenary Barracks
building-W_GuildRaidsEarlyMiddleAge_Archeryrange = Mounted Archer Range
building-W_GuildRaidsEarlyMiddleAge_Stablecataphract = Heavy Cavalry Stable
building-W_GuildRaidsEarlyMiddleAge_Armoredswordsmsanbarracks = Armored Infantry Barracks
building-W_GuildRaidsEarlyMiddleAge_Siegecamp = Catapult Camp
building-W_GuildRaidsHighMiddleAge_Axehammer = Berserker Barracks
building-W_GuildRaidsHighMiddleAge_Archery = Crossbow Range
building-W_GuildRaidsHighMiddleAge_Stable = Knight Stable
building-W_GuildRaidsHighMiddleAge_Dismountedknight = Heavy Infantry Barracks
building-W_GuildRaidsHighMiddleAge_Siege = Trebuchet Camp
building-W_GuildRaidsLateMiddleAge_BidenhnderMercenaryBarracks = Great Sword Warrior Barracks
building-W_GuildRaidsLateMiddleAge_Archeryrange = Longbow Archer Range
building-W_GuildRaidsLateMiddleAge_Stable = Heavy Knight Stable
building-W_GuildRaidsLateMiddleAge_Pikemanbarracks = Imperial Guard Barracks
building-W_GuildRaidsLateMiddleAge_Siegecamp = Cannon Camp
building-H_GuildRaidsEarlyMiddleAge_Townhall = Town Hall
building-I_GuildRaidsEarlyMiddleAge_Impediment1 = Impediment
building-I_GuildRaidsEarlyMiddleAge_Impediment2 = Impediment
extension-step-collect = Collect { $n } { $n ->
    [one] building
   *[other] buildings
}
extension-step-sell = Sell: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-sell-ready = Collect and sell: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-build = Build: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-finish = Finish with shards: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-build-finish = Build and finish with shards: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-rush = Speed up the production with shards: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-rush-collect = Speed up with shards and collect: { $building }{ $n ->
    [1] {""}
   *[other] , { $n } times
}
extension-step-move = Move: { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-step-goods = Produce { $n } { $n ->
    [one] unit
   *[other] units
} of goods, in batches of { $batch }
extension-step-goods-new = Build a goods building ({ $building }), finish it for shards ({ $shards }) and produce { $n } { $n ->
    [one] unit
   *[other] units
} of goods, in batches of { $batch }
extension-step-goods-finish = Finish the goods building for shards ({ $shards }) and produce { $n } { $n ->
    [one] unit
   *[other] units
} of goods, in batches of { $batch }
extension-step-expand-goods = Buy { $n } { $n ->
    [one] expansion
   *[other] expansions
} for goods
extension-step-expand-shards = Buy { $n } { $n ->
    [one] expansion
   *[other] expansions
} for shards
extension-step-remove = Remove { $n } { $n ->
    [one] impediment
   *[other] impediments
}
extension-step-qa-packs = Buy { $n } { $n ->
    [one] pack
   *[other] packs
} of 100,000 QA for shards ({ $shards })
extension-step-goods-building = Build a goods building: { $building }
extension-step-sell-goods-building = Sell the goods building
extension-step-wait = Wait until it is built: { $what }
extension-wait-building = { $building }{ $n ->
    [1] {""}
   *[other] {" × "}{ $n }
}
extension-wait-buildings = { $n } { $n ->
    [one] building
   *[other] buildings
}
extension-wait-goods-building = goods building
extension-qa-city = This harvest's plan builds the QA city: by the forecast, building it now earns the most points. No ordinary harvests come after it.
extension-qa-city-begun = A harvest that builds the QA city
extension-qa-city-stands = The QA city is built: no more harvests till the season's end, spend the QA.
extension-harvest-over = The harvest is complete, working out the next one
extension-strayed = The city has left the plan: what can still be done is shown
extension-points-unread = The season points have not been read, the forecast counts them from 0: open the guild ranking in the game
extension-points-counting = The season points are read, the forecast is being worked out anew
extension-points-enter = The season points are read: the forecast will count from them once you enter the quantum settlement
extension-points-old = The season points were read { WHEN($at) }: open the guild ranking in the game for the forecast to count from the current ones
extension-strategy-season = Strategy of the season of { $month }/{ $day }
extension-failed = The harvest plan could not be computed: the next change of the city brings another try
extension-strategy-plain = The season strategy
extension-closed = The Quantum Incursion is over: the plan comes with the next one
