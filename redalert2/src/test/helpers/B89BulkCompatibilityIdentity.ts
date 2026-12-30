// Independent CRC32 literals from exact limited/current Engine marker streams.
// Eight empty authored YR INIs, compatibility version 0.1; not real mod identity.
export const b89BulkIdentityCases = [
    {
        "profile": "stock",
        "current": "1d7f9307.yr.mod:authored-profile.none",
        "incompatible": [
            "62fce2f8.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "74049fa6.yr.mod:authored-profile.none",
        "incompatible": [
            "f2aa7aa3.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "3deca7f4.yr.mod:authored-profile.none",
        "incompatible": [
            "f6fbb74c.yr.mod:authored-profile.none",
            "4a7a8039.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "a1bd7096.yr.mod:authored-profile.none",
        "incompatible": [
            "3d65ae9d.yr.mod:authored-profile.none",
            "af472914.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "fd4387a.yr.mod:authored-profile.none",
        "incompatible": [
            "ef9a3739.yr.mod:authored-profile.none",
            "e7a11b7f.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "8246c5b6.yr.mod:authored-profile.none",
        "incompatible": [
            "37237d3b.yr.mod:authored-profile.none"
        ]
    }
] as const;
