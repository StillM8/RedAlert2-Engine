// Independent CRC32 literals from the exact prior/current Engine marker streams.
// Eight empty authored YR INIs, compatibility version 0.1; not real mod identity.
export const b88BulkIdentityCases = [
    {
        "profile": "stock",
        "current": "62fce2f8.yr.mod:authored-profile.none",
        "incompatible": [
            "1242e12.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "f2aa7aa3.yr.mod:authored-profile.none",
        "incompatible": [
            "efb456d1.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "f6fbb74c.yr.mod:authored-profile.none",
        "incompatible": [
            "3befb276.yr.mod:authored-profile.none",
            "326a465b.yr.mod:authored-profile.none",
            "ffc87e69.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "3d65ae9d.yr.mod:authored-profile.none",
        "incompatible": [
            "2ec22966.yr.mod:authored-profile.none",
            "b1c49a67.yr.mod:authored-profile.none",
            "600a7af6.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "ef9a3739.yr.mod:authored-profile.none",
        "incompatible": [
            "4519e3b5.yr.mod:authored-profile.none",
            "7631ce15.yr.mod:authored-profile.none",
            "4e4a329.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "37237d3b.yr.mod:authored-profile.none",
        "incompatible": [
            "21fbd8cb.yr.mod:authored-profile.none"
        ]
    }
] as const;
