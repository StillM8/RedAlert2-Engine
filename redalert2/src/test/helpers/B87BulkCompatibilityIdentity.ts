// Independent CRC32 literals: eight empty authored YR INIs and compatibility version 0.1.
// These are canonical fixture identities, not a claim that all real mod data has this identity.
export const b87BulkIdentityCases = [
    {
        "profile": "stock",
        "current": "1242e12.yr.mod:authored-profile.none",
        "incompatible": [
            "8c2c9eab.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "efb456d1.yr.mod:authored-profile.none",
        "incompatible": [
            "dc1c3d62.yr.mod:authored-profile.none",
            "5bbaf621.yr.mod:authored-profile.none",
            "68129d92.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "3befb276.yr.mod:authored-profile.none",
        "incompatible": [
            "4a4781a0.yr.mod:authored-profile.none",
            "e2529a5f.yr.mod:authored-profile.none",
            "abb47348.yr.mod:authored-profile.none",
            "3d427c18.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "2ec22966.yr.mod:authored-profile.none",
        "incompatible": [
            "820ea92d.yr.mod:authored-profile.none",
            "51f71d77.yr.mod:authored-profile.none",
            "d019d50b.yr.mod:authored-profile.none",
            "46efda5b.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "4519e3b5.yr.mod:authored-profile.none",
        "incompatible": [
            "9c0f8c73.yr.mod:authored-profile.none",
            "ec553018.yr.mod:authored-profile.none",
            "4ce0e1da.yr.mod:authored-profile.none",
            "da16ee8a.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "21fbd8cb.yr.mod:authored-profile.none",
        "incompatible": [
            "67b341c2.yr.mod:authored-profile.none",
            "f3263886.yr.mod:authored-profile.none",
            "b56ea18f.yr.mod:authored-profile.none"
        ]
    }
] as const;
