// Independent CRC32 literals: the same eight empty authored YR INIs and compatibility version 0.1.
// v2 changes only the ordinary crew raw LeaveRubble scope; old-v1 and omitted markers remain incompatible.
export const aresCrewLeaveRubbleIdentityCases = [
    {
        "profile": "stock",
        "current": "70494d16.yr.mod:authored-profile.none",
        "incompatible": [
            "62fce2f8.yr.mod:authored-profile.none",
            "1242e12.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "f0747d84.yr.mod:authored-profile.none",
        "incompatible": [
            "f2aa7aa3.yr.mod:authored-profile.none",
            "efb456d1.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "b8d19a50.yr.mod:authored-profile.none",
        "incompatible": [
            "f6fbb74c.yr.mod:authored-profile.none",
            "326a465b.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "f726b83e.yr.mod:authored-profile.none",
        "incompatible": [
            "3d65ae9d.yr.mod:authored-profile.none",
            "b1c49a67.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "80a6978.yr.mod:authored-profile.none",
        "incompatible": [
            "ef9a3739.yr.mod:authored-profile.none",
            "7631ce15.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "fe2cf6f4.yr.mod:authored-profile.none",
        "incompatible": [
            "37237d3b.yr.mod:authored-profile.none",
            "21fbd8cb.yr.mod:authored-profile.none"
        ]
    }
] as const;
