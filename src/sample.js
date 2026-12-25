/** Built-in demo part: IPE300, 2400 mm, 30 deg mitre at the start and a coped end.
 *  It holds every block of the DSTV standard, so some do not belong together in a
 *  real file. The same text as samples/B-101_IPE300.nc1. */
export const SAMPLE = `ST
  PROJECT-4417
  DRW-14
  1
  B-101
  S355JR
  1
  IPE300
  I
  2400.00, 2410.00
  300.00
  150.00
  10.70
  7.10
  15.00
  42.20
  1.254
  -30.00
  0.00
  0.00
  0.00
  Sample part with every block of the DSTV standard
  Text info 2
  Text info 3
  Text info 4
** AK: skew cut, notches with a drilled (w) and a tangential (t) corner,
** arc radii, and welding preparation on one and on both sides
AK
  v     0.00u    0.00     0.00
     2300.00     0.00     0.00
     2300.00    50.00   -10.00
     2300.00    60.00w  -10.00
     2310.00    60.00     0.00
     2400.00    60.00     0.00    45.00     3.00
     2400.00   240.00     0.00    45.00     3.00   -45.00     3.00
     2300.00   240.00   -20.00
     2280.00   240.00t  -20.00
     2280.00   260.00     0.00
     2280.00   300.00     0.00
      173.21   300.00     0.00
        0.00     0.00     0.00
AK
  o   173.21s    0.00     0.00    10.00     0.00
  o  2280.00s    0.00     0.00
  o  2280.00s  150.00     0.00
  o   173.21s  150.00     0.00
  o   173.21s    0.00     0.00
AK
  u     0.00     0.00     0.00
  u  2300.00     0.00     0.00
  u  2300.00   150.00     0.00
  u     0.00   150.00     0.00
  u     0.00     0.00     0.00
** IK: a cut-out on each face, clockwise, the first with rounded corners
IK
  v  1400.00o  110.00     0.00
  v  1400.00o  190.00   -10.00
  v  1410.00o  200.00     0.00
  v  1490.00o  200.00   -10.00
  v  1500.00o  190.00     0.00
  v  1500.00o  110.00   -10.00
  v  1490.00o  100.00     0.00
  v  1410.00o  100.00   -10.00
  v  1400.00o  110.00     0.00
IK
  h   600.00   120.00     0.00
  h   600.00   180.00     0.00
  h   660.00   150.00     0.00
  h   600.00   120.00     0.00
IK
  o  1750.00s   20.00     0.00
  o  1750.00s   50.00     0.00
  o  1830.00s   50.00     0.00
  o  1830.00s   20.00     0.00
  o  1750.00s   20.00     0.00
IK
  u  1200.00   100.00     0.00
  u  1200.00   130.00     0.00
  u  1260.00   130.00     0.00
  u  1260.00   100.00     0.00
  u  1200.00   100.00     0.00
** BO on the web: measured from the bottom (u), the top (o), the axis (s)
** or as before; then slots, a rectangular hole and the hole types
BO
  v   340.00u  150.00    22.00     0.00
  v   400.00o   75.00    18.00     0.00
  v   400.00   225.00    18.00
  v  1200.00s  150.00    26.00     0.00l   60.00     0.00     0.00
  v  1900.00s  150.00    22.00     0.00l   40.00     0.00    90.00
  v  1050.00u   80.00    10.00     0.00l   40.00    20.00    10.00
  v  2200.00s  150.00    22.00     0.00
  v   500.00u  100.00g   16.00     0.00
  v   500.00u  200.00l   16.00     0.00
  v   700.00u  100.00m    0.00     0.00
  v   800.00u  100.00s   18.00     4.00
  v   800.00u  100.00     9.00     0.00
  v   800.00u  200.00s   18.00     4.00     0.00     0.00    90.00
  v   800.00u  200.00     9.00     0.00
** the same, without a face on every row and without spaces
BO
  v900.00u100.00g12.00 0.00
   900.00 200.00 12.00 0.00l30.00 0.00 45.00
BO
  h  2050.00u  100.00    18.00     0.00
  h  2050.00u  200.00    18.00     0.00l   30.00     0.00    45.00
BO
  o   700.00s   40.00    18.00     0.00
  o   700.00s  110.00    18.00     0.00
  o   900.00s   40.00    18.00     6.00
  o   900.00s  110.00g   12.00     6.00
  o  1500.00s   75.00    22.00     0.00l   80.00     0.00     0.00
  o  1650.00s   75.00    14.00     5.00l   30.00     0.00     0.00
BO
  u   800.00s   75.00    20.00     0.00
  u  1600.00s   75.00    20.00     0.00l   50.00     0.00    45.00
  u  1000.00s   75.00m    0.00     0.00
** SI: turning with the piece (r), forced (z) or in place
SI
  v  1150.00u  210.00     0.00  10  B-101
  h   300.00s  100.00    90.00  20r H-1
  o  1100.00    60.00     0.00  30r sample
  u   300.00o   60.00     0.00  15z two words
  v1000.00u250.00 0.00 10r101
** PU and KO: powder and punch marks, with an arc and with one face code
PU
  v   100.00u   50.00     0.00
      200.00    50.00    20.00
      220.00    70.00     0.00
KO
  o   300.00s   20.00     0.00
  o   300.00s  130.00     0.00
** SC: the skew cut at the start and the square cut at the end. A real
** file has either AK or SC, not both
SC
      0.00     0.00     0.00    -0.866    0.50     0.00
   2400.00     0.00     0.00     1.00     0.00     0.00
TO
    -1.00     2.00
UE
  v  1200.00    15.00
  o  1200.00     2.00
** KA belongs on a bent sheet: a bend with and without a radius
KA
     25.00     0.00    25.00   100.00   -90.00    15.00
    225.00     0.00   225.00   100.00    90.00
** PR belongs with profile code SO: the outside (+) and a hollow (-)
PR
  +    0.00     0.00     0.00
  +    0.00   300.00     5.00
  +  150.00   300.00     0.00
  +  150.00     0.00     0.00
  +    0.00     0.00     0.00
  -   10.00    10.00     0.00
  -  140.00    10.00     0.00
  -  140.00   290.00     0.00
  -   10.00   290.00     0.00
  -   10.00    10.00     0.00
** Extra planes, each with the geometry that lies on it
E1
      0.00     0.00    90.00
    100.00     0.00    90.00
      0.00   151.00    41.00
B1
   1100.00u   53.00    18.00     0.00
   1300.00u   53.00    18.00     0.00l   40.00     0.00     0.00
S1
    100.00u   50.00     0.00   5  E1/1
A1
      0.00     0.00     0.00
   2400.00     0.00     0.00
   2400.00   100.00     0.00
      0.00   100.00     0.00
      0.00     0.00     0.00
I1
    500.00    20.00     0.00
    500.00    60.00     0.00
    560.00    60.00     0.00
    560.00    20.00     0.00
    500.00    20.00     0.00
P1
    200.00    10.00     0.00
    300.00    10.00     0.00
K1
    400.00    10.00     0.00
    450.00    10.00     0.00
E2
      0.00   300.00     0.00
    100.00   300.00     0.00
      0.00   300.00   100.00
B2
    250.00u   75.00g   12.00     0.00
IN
  BESTELLER : Example customer
  OBJEKT : Example hall
  PROJEKTLEITER : A. Example
  STARTTERMIN : 01.02.2026
  ENDTERMIN : 01.03.2026
  GRUNDANSTRICH : Zinc phosphate
  DECKANSTRICH : RAL 7016
  ENTZUNDERUNG : SA 2.5
  VERZINKUNG : None
  GEZEICHNET VON : B. Example
  GEZEICHNET AM : 05.01.2026
  GEPRÜFT VON : C. Example
  GEPRÜFT AM : 06.01.2026
EN
`;
