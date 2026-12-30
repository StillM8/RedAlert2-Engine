// Independent CRC32 literals from exact limited/current Engine marker streams.
// Eight empty authored YR INIs, compatibility version 0.1; not real mod identity.
export const b90BulkIdentityCases = [
    {
        "profile": "stock",
        "current": "6892b72e.yr.mod:authored-profile.none",
        "incompatible": [
            "1d7f9307.yr.mod:authored-profile.none",
            "d35994c3.yr.mod:authored-profile.none",
            "62fce2f8.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "815b49a5.yr.mod:authored-profile.none",
        "incompatible": [
            "74049fa6.yr.mod:authored-profile.none",
            "ef2d8229.yr.mod:authored-profile.none",
            "f2aa7aa3.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "f746e120.yr.mod:authored-profile.none",
        "incompatible": [
            "3deca7f4.yr.mod:authored-profile.none",
            "96b9d2d8.yr.mod:authored-profile.none",
            "f6fbb74c.yr.mod:authored-profile.none",
            "c31bb7c9.yr.mod:authored-profile.none",
            "4a7a8039.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "362065e0.yr.mod:authored-profile.none",
        "incompatible": [
            "a1bd7096.yr.mod:authored-profile.none",
            "daaeeefa.yr.mod:authored-profile.none",
            "3d65ae9d.yr.mod:authored-profile.none",
            "7ef877d3.yr.mod:authored-profile.none",
            "af472914.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "f1e95411.yr.mod:authored-profile.none",
        "incompatible": [
            "fd4387a.yr.mod:authored-profile.none",
            "2f910c1d.yr.mod:authored-profile.none",
            "ef9a3739.yr.mod:authored-profile.none",
            "f8909e4f.yr.mod:authored-profile.none",
            "e7a11b7f.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "fc0f757a.yr.mod:authored-profile.none",
        "incompatible": [
            "8246c5b6.yr.mod:authored-profile.none",
            "9b242252.yr.mod:authored-profile.none",
            "37237d3b.yr.mod:authored-profile.none"
        ]
    }
] as const;
