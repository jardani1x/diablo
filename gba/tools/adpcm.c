/* 16-bit mono in, 4-bit IMA out: adpcm in.raw out.bin. The tune is encoded twice round so the loop point carries the right history. */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
static const int16_t st[89] = {7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767};
static const int8_t ix[8] = {-1,-1,-1,-1,2,4,6,8};
static int p, k;
static int enc(int s) { int d = s - p, c = 0, q = st[k], e = q >> 3; if (d < 0) { c = 8; d = -d; } if (d >= q) { c |= 4; d -= q; e += q; } if (d >= q >> 1) { c |= 2; d -= q >> 1; e += q >> 1; } if (d >= q >> 2) { c |= 1; e += q >> 2; } p += c & 8 ? -e : e; if (p > 32767) p = 32767; if (p < -32768) p = -32768; k += ix[c & 7]; if (k < 0) k = 0; if (k > 88) k = 88; return c; }
int main(int n, char **a) {
  FILE *f = fopen(a[1], "rb"); fseek(f, 0, 2); long N = ftell(f) / 2 & ~1L; rewind(f); int16_t *x = malloc(N * 2); if (fread(x, 2, N, f) != (size_t)N) return 1; fclose(f);
  for (long i = N > 40000 ? N - 40000 : 0; i < N; i++) enc(x[i]);
  int32_t h[2] = {(int32_t)N, (p & 0xffff) | k << 16}; uint8_t *o = malloc(N / 2); double e = 0, s = 0; for (long i = 0; i < N; i++) { int c = enc(x[i]); if (i & 1) o[i >> 1] |= c << 4; else o[i >> 1] = c; e += (double)(x[i] - p) * (x[i] - p); s += (double)x[i] * x[i]; }
  f = fopen(a[2], "wb"); fwrite(h, 4, 2, f); fwrite(o, 1, N / 2, f); fclose(f); printf("%s %.1f s, %.2f MB, noise %.1f dB below\n", a[2], N / 18157.0, N / 2 / 1048576.0, 10 * __builtin_log10(s / e)); (void)n; return 0; }
