require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');

const app = express();
app.use(express.json());

mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hotel_booking')
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.log(err));

// Schemas
const roomSchema = new mongoose.Schema({
  roomNumber: { type: String, required: true, unique: true },
  roomType: { type: String, required: true, enum: ['Single', 'Double', 'Deluxe'] },
  pricePerNight: { type: Number, required: true, min: 0 },
  capacity: { type: Number, required: true, min: 1 },
  amenities: [String],
  status: { type: String, enum: ['Available', 'Maintenance'], default: 'Available' }
});

const customerSchema = new mongoose.Schema({
  customerName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true },
  address: { type: String, required: true },
  idProofType: { type: String, required: true, enum: ['Aadhaar', 'Passport', 'Driving Licence'] },
  createdAt: { type: Date, default: Date.now }
});

const bookingSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  checkInDate: { type: Date, required: true },
  checkOutDate: { type: Date, required: true },
  numberOfGuests: { type: Number, required: true, min: 1 },
  totalAmount: { type: Number, required: true },
  bookingStatus: { type: String, enum: ['Confirmed', 'Cancelled'], default: 'Confirmed' },
  bookingDate: { type: Date, default: Date.now }
});

const Room = mongoose.model('Room', roomSchema);
const Customer = mongoose.model('Customer', customerSchema);
const Booking = mongoose.model('Booking', bookingSchema);

// Rooms
app.post('/api/rooms', async (req, res) => {
  try { res.status(201).json(await Room.create(req.body)); }
  catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/rooms', async (req, res) => {
  res.json(await Room.find());
});

app.get('/api/rooms/:id', async (req, res) => {
  try {
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json(room);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.put('/api/rooms/:id', async (req, res) => {
  try {
    const room = await Room.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json(room);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.delete('/api/rooms/:id', async (req, res) => {
  try {
    const room = await Room.findByIdAndDelete(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json({ message: 'Room deleted' });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Customers
app.post('/api/customers', async (req, res) => {
  try { res.status(201).json(await Customer.create(req.body)); }
  catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/customers', async (req, res) => {
  res.json(await Customer.find());
});

app.get('/api/customers/:id', async (req, res) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.put('/api/customers/:id', async (req, res) => {
  try {
    const customer = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.delete('/api/customers/:id', async (req, res) => {
  try {
    const customer = await Customer.findByIdAndDelete(req.params.id);
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json({ message: 'Customer deleted' });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Bookings
app.post('/api/bookings', async (req, res) => {
  try {
    const { customerId, roomId, checkInDate, checkOutDate, numberOfGuests } = req.body;
    const customer = await Customer.findById(customerId);
    const room = await Room.findById(roomId);
    if (!customer || !room) return res.status(404).json({ error: 'Customer or Room not found' });
    if (room.status !== 'Available') return res.status(400).json({ error: 'Room unavailable' });
    if (numberOfGuests > room.capacity) return res.status(400).json({ error: 'Exceeds room capacity' });

    const checkIn = new Date(checkInDate);
    const checkOut = new Date(checkOutDate);
    if (checkOut <= checkIn) return res.status(400).json({ error: 'Invalid dates' });

    const overlap = await Booking.findOne({
      roomId,
      bookingStatus: 'Confirmed',
      checkInDate: { $lt: checkOut },
      checkOutDate: { $gt: checkIn }
    });
    if (overlap) return res.status(409).json({ error: 'Room already booked' });

    const nights = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));
    const booking = await Booking.create({
      customerId, roomId, checkInDate: checkIn, checkOutDate: checkOut,
      numberOfGuests, totalAmount: nights * room.pricePerNight
    });
    res.status(201).json(booking);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/bookings', async (req, res) => {
  res.json(await Booking.find().populate('customerId roomId'));
});

app.get('/api/bookings/:id', async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('customerId roomId');
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    res.json(booking);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/bookings/customer/:customerId', async (req, res) => {
  try {
    res.json(await Booking.find({ customerId: req.params.customerId }).populate('roomId'));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.put('/api/bookings/:id/cancel', async (req, res) => {
  try {
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { bookingStatus: 'Cancelled' },
      { new: true }
    );
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    res.json(booking);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
