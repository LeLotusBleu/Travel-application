// Canned response shaped like a real route_transit result, used when NAVITIME_MOCK=true
// so the UI can be developed without spending any of the 500 monthly calls.
export const MOCK_ROUTE_RESPONSE = {
  items: [
    {
      summary: {
        move: {
          transit_count: 3,
          walk_distance: 1909,
          from_time: "2027-03-15T10:00:00+09:00",
          to_time: "2027-03-15T13:27:00+09:00",
          time: 207,
          distance: 158009,
          reference_fare: { lowest_total_ticket: 6370, lowest_total_ic: 6370 },
        },
      },
      sections: [
        { type: "point", name: "start" },
        { type: "move", move: "walk", from_time: "2027-03-15T10:00:00+09:00", to_time: "2027-03-15T10:16:00+09:00", time: 16, distance: 1230, line_name: "Walk" },
        { type: "point", name: "Fukuoka Airport" },
        { type: "move", move: "local_train", from_time: "2027-03-15T10:20:00+09:00", to_time: "2027-03-15T10:25:00+09:00", time: 5, distance: 3300, line_name: "Fukuoka City Subway Airport Line" },
        { type: "point", name: "Hakata" },
        { type: "move", move: "superexpress_train", from_time: "2027-03-15T11:02:00+09:00", to_time: "2027-03-15T13:00:00+09:00", time: 118, distance: 140000, line_name: "Relay Kamome / Nishi-Kyushu Shinkansen" },
        { type: "point", name: "Nagasaki" },
        { type: "move", move: "walk", from_time: "2027-03-15T13:05:00+09:00", to_time: "2027-03-15T13:27:00+09:00", time: 22, distance: 1500, line_name: "Walk" },
        { type: "point", name: "goal" },
      ],
    },
  ],
};
