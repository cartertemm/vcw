export const data = {
	routes: {
		UAL: { 1: 'KSFO-KJFK', 2: 'KSFO-KORD-KJFK' },
		FDX: { 9: 'KSFO-KJFK' },
	},
	airports: {
		KSFO: ['San Francisco International Airport', 'San Francisco', 'United States', 37.619, -122.375],
		KJFK: ['John F Kennedy International Airport', 'New York', 'United States', 40.6398, -73.7789],
		KORD: ['Chicago O\'Hare International Airport', 'Chicago', 'United States', 41.9786, -87.9048],
		EGLL: ['London Heathrow Airport', 'London', 'United Kingdom', 51.4706, -0.4619],
	},
	airlines: { UAL: 'United Airlines', FDX: 'FedEx', CFR: 'Cal Fire' },
	planes: { aaa001: 'B738', aaa002: 'B77W', aaa003: 'B763' },
	populations: [
		{ name: 'Smallville', kind: 'city', population: 500_000 },
		{ name: 'Midstate', kind: 'state', population: 600_000 },
		{ name: 'Big City, Somewhere', kind: 'city', population: 900_000 },
	],
};

export function plane(overrides = {}) {
	return { id: 'aaa001', callsign: 'UAL1', lat: 41, lon: -100, alt: 11000, speed: 230, track: 90, squawk: '1234', ...overrides };
}
