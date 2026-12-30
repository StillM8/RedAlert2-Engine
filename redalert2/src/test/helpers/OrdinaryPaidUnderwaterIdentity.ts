// Independently computed standard CRC32 of eight empty authored YR INIs and exact marker order, version 0.1.
// Current v4, previous v3/v2/v1 and omitted ordinary naval paid placement marker.
export const ordinaryPaidUnderwaterIdentityCases = [
    {
        "profile": "stock",
        "current": "1df86f5d.yr.mod:authored-profile.none",
        "incompatible": [
            "70494d16.yr.mod:authored-profile.none",
            "ee39f455.yr.mod:authored-profile.none",
            "97d939d1.yr.mod:authored-profile.none",
            "afc3ad5e.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "19dd621.yr.mod:authored-profile.none",
        "incompatible": [
            "f0747d84.yr.mod:authored-profile.none",
            "5cc147e5.yr.mod:authored-profile.none",
            "726f0f07.yr.mod:authored-profile.none",
            "11437f98.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "57e968cc.yr.mod:authored-profile.none",
        "incompatible": [
            "b8d19a50.yr.mod:authored-profile.none",
            "5584bff9.yr.mod:authored-profile.none",
            "b90ad743.yr.mod:authored-profile.none",
            "20ba4228.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "bb294298.yr.mod:authored-profile.none",
        "incompatible": [
            "f726b83e.yr.mod:authored-profile.none",
            "64b2f232.yr.mod:authored-profile.none",
            "b7f2a67.yr.mod:authored-profile.none",
            "9962ffcc.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "20abc8d3.yr.mod:authored-profile.none",
        "incompatible": [
            "80a6978.yr.mod:authored-profile.none",
            "43fa5336.yr.mod:authored-profile.none",
            "9fea1de4.yr.mod:authored-profile.none",
            "6fafea4f.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "bcb95dfd.yr.mod:authored-profile.none",
        "incompatible": [
            "fe2cf6f4.yr.mod:authored-profile.none",
            "6f8b17c1.yr.mod:authored-profile.none",
            "61232df.yr.mod:authored-profile.none",
            "5fb768de.yr.mod:authored-profile.none"
        ]
    }
] as const;
