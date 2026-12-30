// Independent CRC32 literals from exact B90limited and B91 Engine streams.
// Eight empty authored YR INIs, compatibility version 0.1; not real mod identity.
export const b91HistoricalIdentityCases = [
    {
        "profile": "stock",
        "current": "bd4015f8.yr.mod:authored-profile.none",
        "incompatible": [
            "6892b72e.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "c31e2254.yr.mod:authored-profile.none",
        "incompatible": [
            "815b49a5.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "7faecdd4.yr.mod:authored-profile.none",
        "incompatible": [
            "f746e120.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "76915984.yr.mod:authored-profile.none",
        "incompatible": [
            "362065e0.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "e3def6d8.yr.mod:authored-profile.none",
        "incompatible": [
            "f1e95411.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "a920ecc6.yr.mod:authored-profile.none",
        "incompatible": [
            "fc0f757a.yr.mod:authored-profile.none"
        ]
    }
] as const;

// Exact current merged stream, historical private B91 crew-v1 and individual missing marker controls.
export const b91BulkIdentityCases = [
    {
        "profile": "stock",
        "current": "f784e51c.yr.mod:authored-profile.none",
        "incompatible": [
            "bd4015f8.yr.mod:authored-profile.none",
            "5a51e102.yr.mod:authored-profile.none",
            "535ef5c3.yr.mod:authored-profile.none",
            "91c2c5a9.yr.mod:authored-profile.none",
            "90dd6f05.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "npatch",
        "current": "deb758d8.yr.mod:authored-profile.none",
        "incompatible": [
            "c31e2254.yr.mod:authored-profile.none",
            "a9c70139.yr.mod:authored-profile.none",
            "241bdeb6.yr.mod:authored-profile.none",
            "d5decfbd.yr.mod:authored-profile.none",
            "d35319e4.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos",
        "current": "2d28e5d7.yr.mod:authored-profile.none",
        "incompatible": [
            "7faecdd4.yr.mod:authored-profile.none",
            "530ed205.yr.mod:authored-profile.none",
            "254f1dcf.yr.mod:authored-profile.none",
            "a400ce8e.yr.mod:authored-profile.none",
            "50907d93.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos include",
        "current": "7dd72831.yr.mod:authored-profile.none",
        "incompatible": [
            "76915984.yr.mod:authored-profile.none",
            "f4a78ec7.yr.mod:authored-profile.none",
            "773c2955.yr.mod:authored-profile.none",
            "d60a39a2.yr.mod:authored-profile.none",
            "a39b0da4.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "phobos inheritance",
        "current": "adb07b1c.yr.mod:authored-profile.none",
        "incompatible": [
            "e3def6d8.yr.mod:authored-profile.none",
            "681351c7.yr.mod:authored-profile.none",
            "4569b246.yr.mod:authored-profile.none",
            "6a333d23.yr.mod:authored-profile.none",
            "240f115b.yr.mod:authored-profile.none"
        ]
    },
    {
        "profile": "mixed",
        "current": "825a9bd3.yr.mod:authored-profile.none",
        "incompatible": [
            "a920ecc6.yr.mod:authored-profile.none",
            "18097865.yr.mod:authored-profile.none",
            "78f67fd0.yr.mod:authored-profile.none",
            "ba0cb87c.yr.mod:authored-profile.none",
            "8acbad5e.yr.mod:authored-profile.none"
        ]
    }
] as const;
